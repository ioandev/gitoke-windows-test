use std::collections::{HashMap, HashSet};
use crate::models::{GitCommit, Route};

pub fn calculate_graph_layout(commits: &mut Vec<GitCommit>) {
    let commit_by_hash: HashMap<String, usize> = commits
        .iter()
        .enumerate()
        .map(|(idx, commit)| (commit.hash.clone(), idx))
        .collect();
    
    let mut hash_to_column: HashMap<String, usize> = HashMap::new();
    hash_to_column.reserve(commits.len());
    
    // Track active columns - Vec is faster than HashMap for small indices
    let mut active_columns: Vec<Option<usize>> = Vec::new();
    
    // Find all commits that are on origin/main or origin/master by walking the first-parent chain
    let mut main_branch_commits = HashSet::new();
    
    // Try to find main branch in order of preference
    let main_head = commits.iter().find(|c| c.branches.contains(&"origin/main".to_string()))
        .or_else(|| commits.iter().find(|c| c.branches.contains(&"origin/master".to_string())))
        .or_else(|| commits.iter().find(|c| c.branches.contains(&"main".to_string())))
        .or_else(|| commits.iter().find(|c| c.branches.contains(&"master".to_string())));
    
    if let Some(main_head) = main_head {
        let mut current_hash = main_head.hash.clone();
        loop {
            main_branch_commits.insert(current_hash.clone());
            
            if let Some(&idx) = commit_by_hash.get(&current_hash) {
                let commit = &commits[idx];
                if commit.parents.is_empty() {
                    break;
                }
                // Follow first parent (main line)
                current_hash = commit.parents[0].clone();
            } else {
                break;
            }
        }
    }
    
    // Reserve column 0 for main branch if it exists
    if !main_branch_commits.is_empty() {
        active_columns.push(None);
    }
    
    // Process commits in order (newest to oldest)
    for (idx, commit) in commits.iter().enumerate() {
        let is_main_branch = main_branch_commits.contains(&commit.hash);
        
        let column = assign_column(
            commit,
            is_main_branch,
            &main_branch_commits,
            &commit_by_hash,
            &hash_to_column,
            &mut active_columns,
            commits,
        );
        
        hash_to_column.insert(commit.hash.clone(), column);
        
        // Mark column as active by storing the parent index it reaches to
        if !commit.parents.is_empty() {
            if let Some(&parent_idx) = commit_by_hash.get(&commit.parents[0]) {
                // Ensure we have enough columns
                while active_columns.len() <= column {
                    active_columns.push(None);
                }
                active_columns[column] = Some(parent_idx);
            }
        }
        
        // Free up columns that have reached their destination
        for col_idx in 0..active_columns.len() {
            if let Some(end_idx) = active_columns[col_idx] {
                if end_idx <= idx {
                    active_columns[col_idx] = None;
                }
            }
        }
    }
    
    // Assign columns and routes to commits
    for commit in commits.iter_mut() {
        let column = *hash_to_column.get(&commit.hash).unwrap_or(&0);
        commit.column = column;
        
        // Create routes to parents for merge visualization
        if commit.parents.len() > 1 {
            commit.routes.reserve(commit.parents.len() - 1);
            for parent_hash in commit.parents.iter().skip(1) {
                if let Some(&parent_column) = hash_to_column.get(parent_hash) {
                    commit.routes.push(Route {
                        from: column,
                        to: parent_column,
                    });
                }
            }
        }
    }
}

fn assign_column(
    commit: &GitCommit,
    is_main_branch: bool,
    main_branch_commits: &HashSet<String>,
    commit_by_hash: &HashMap<String, usize>,
    hash_to_column: &HashMap<String, usize>,
    active_columns: &mut Vec<Option<usize>>,
    commits: &[GitCommit],
) -> usize {
    if commit.children.is_empty() {
        // Branch head
        if is_main_branch {
            0
        } else {
            find_free_column(active_columns, !main_branch_commits.is_empty())
        }
    } else {
        // Has children - inherit from first child or use column 0 if on main branch
        if is_main_branch {
            return 0;
        }
        
        // If we have multiple children, find the one in the lowest column that has us as first parent
        let mut best_column: Option<usize> = None;
        
        for child_hash in &commit.children {
            if let Some(&child_idx) = commit_by_hash.get(child_hash) {
                if child_idx < commits.len() {
                    let child = &commits[child_idx];
                    
                    // Check if we're the first parent of this child
                    if !child.parents.is_empty() && child.parents[0] == commit.hash {
                        if let Some(&child_col) = hash_to_column.get(child_hash) {
                            // Keep the lowest column
                            if best_column.is_none() || child_col < best_column.unwrap() {
                                best_column = Some(child_col);
                            }
                        }
                    }
                }
            }
        }
        
        if let Some(col) = best_column {
            col
        } else {
            // No child has us as first parent - we're branching off
            find_free_column(active_columns, !main_branch_commits.is_empty())
        }
    }
}

fn find_free_column(active_columns: &mut Vec<Option<usize>>, skip_zero: bool) -> usize {
    let start = if skip_zero { 1 } else { 0 };

    active_columns.iter().skip(start).position(|&c| c.is_none())
        .map(|pos| pos + start)
        .unwrap_or_else(|| {
            active_columns.push(None);
            active_columns.len() - 1
        })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::GitCommit;

    // Helper function to create a test commit
    fn create_commit(
        hash: &str,
        parents: Vec<&str>,
        children: Vec<&str>,
        branches: Vec<&str>,
    ) -> GitCommit {
        GitCommit {
            hash: hash.to_string(),
            message: format!("Commit {}", hash),
            author: "Test Author".to_string(),
            email: "test@example.com".to_string(),
            timestamp: 0,
            branches: branches.iter().map(|s| s.to_string()).collect(),
            parents: parents.iter().map(|s| s.to_string()).collect(),
            children: children.iter().map(|s| s.to_string()).collect(),
            column: 0,
            routes: Vec::new(),
        }
    }

    #[test]
    fn test_empty_commits() {
        let mut commits = Vec::new();
        calculate_graph_layout(&mut commits);
        assert_eq!(commits.len(), 0);
    }

    #[test]
    fn test_single_commit() {
        let mut commits = vec![
            create_commit("a", vec![], vec![], vec!["main"]),
        ];

        calculate_graph_layout(&mut commits);

        assert_eq!(commits[0].column, 0);
        assert_eq!(commits[0].routes.len(), 0);
    }

    #[test]
    fn test_linear_history() {
        // a <- b <- c (main)
        let mut commits = vec![
            create_commit("c", vec!["b"], vec![], vec!["main"]),
            create_commit("b", vec!["a"], vec!["c"], vec![]),
            create_commit("a", vec![], vec!["b"], vec![]),
        ];

        calculate_graph_layout(&mut commits);

        // All commits should be in column 0
        assert_eq!(commits[0].column, 0);
        assert_eq!(commits[1].column, 0);
        assert_eq!(commits[2].column, 0);

        // No merge routes
        assert_eq!(commits[0].routes.len(), 0);
        assert_eq!(commits[1].routes.len(), 0);
        assert_eq!(commits[2].routes.len(), 0);
    }

    #[test]
    fn test_simple_branch() {
        // a <- b (main)
        //   <- c (feature)
        let mut commits = vec![
            create_commit("c", vec!["a"], vec![], vec!["feature"]),
            create_commit("b", vec!["a"], vec![], vec!["main"]),
            create_commit("a", vec![], vec!["b", "c"], vec![]),
        ];

        calculate_graph_layout(&mut commits);

        // Main branch should be in column 0
        assert_eq!(commits[1].column, 0);
        assert_eq!(commits[2].column, 0);

        // Feature branch should be in column 1
        assert_eq!(commits[0].column, 1);
    }

    #[test]
    fn test_merge_commit() {
        // a <- b <- d (main, merge)
        //   <- c ---^
        let mut commits = vec![
            create_commit("d", vec!["b", "c"], vec![], vec!["main"]),
            create_commit("c", vec!["a"], vec!["d"], vec![]),
            create_commit("b", vec!["a"], vec!["d"], vec![]),
            create_commit("a", vec![], vec!["b", "c"], vec![]),
        ];

        calculate_graph_layout(&mut commits);

        // Main branch commits should be in column 0
        assert_eq!(commits[0].column, 0);
        assert_eq!(commits[2].column, 0);
        assert_eq!(commits[3].column, 0);

        // Branch commit should be in a different column
        assert_eq!(commits[1].column, 1);

        // Merge commit should have a route from column 0 to column 1
        assert_eq!(commits[0].routes.len(), 1);
        assert_eq!(commits[0].routes[0].from, 0);
        assert_eq!(commits[0].routes[0].to, 1);
    }

    #[test]
    fn test_multiple_branches() {
        // a <- b <- e (main)
        //   <- c (feature1)
        //   <- d (feature2)
        let mut commits = vec![
            create_commit("e", vec!["b"], vec![], vec!["main"]),
            create_commit("d", vec!["a"], vec![], vec!["feature2"]),
            create_commit("c", vec!["a"], vec![], vec!["feature1"]),
            create_commit("b", vec!["a"], vec!["e"], vec![]),
            create_commit("a", vec![], vec!["b", "c", "d"], vec![]),
        ];

        calculate_graph_layout(&mut commits);

        // Main branch should be in column 0
        assert_eq!(commits[0].column, 0);
        assert_eq!(commits[3].column, 0);
        assert_eq!(commits[4].column, 0);

        // Feature branches should be in different columns
        assert!(commits[1].column >= 1);
        assert!(commits[2].column >= 1);
        assert_ne!(commits[1].column, commits[2].column);
    }

    #[test]
    fn test_main_branch_detection_origin_main() {
        let mut commits = vec![
            create_commit("b", vec!["a"], vec![], vec!["origin/main"]),
            create_commit("a", vec![], vec!["b"], vec![]),
        ];

        calculate_graph_layout(&mut commits);

        // Both commits should be in column 0
        assert_eq!(commits[0].column, 0);
        assert_eq!(commits[1].column, 0);
    }

    #[test]
    fn test_main_branch_detection_origin_master() {
        let mut commits = vec![
            create_commit("b", vec!["a"], vec![], vec!["origin/master"]),
            create_commit("a", vec![], vec!["b"], vec![]),
        ];

        calculate_graph_layout(&mut commits);

        // Both commits should be in column 0
        assert_eq!(commits[0].column, 0);
        assert_eq!(commits[1].column, 0);
    }

    #[test]
    fn test_main_branch_detection_main() {
        let mut commits = vec![
            create_commit("b", vec!["a"], vec![], vec!["main"]),
            create_commit("a", vec![], vec!["b"], vec![]),
        ];

        calculate_graph_layout(&mut commits);

        // Both commits should be in column 0
        assert_eq!(commits[0].column, 0);
        assert_eq!(commits[1].column, 0);
    }

    #[test]
    fn test_main_branch_detection_master() {
        let mut commits = vec![
            create_commit("b", vec!["a"], vec![], vec!["master"]),
            create_commit("a", vec![], vec!["b"], vec![]),
        ];

        calculate_graph_layout(&mut commits);

        // Both commits should be in column 0
        assert_eq!(commits[0].column, 0);
        assert_eq!(commits[1].column, 0);
    }

    #[test]
    fn test_complex_merge_history() {
        // Complex history with multiple merges:
        // a <- b <- d <- f (main)
        //   <- c ---^    |
        //   <- e --------^
        let mut commits = vec![
            create_commit("f", vec!["d", "e"], vec![], vec!["main"]),
            create_commit("e", vec!["a"], vec!["f"], vec![]),
            create_commit("d", vec!["b", "c"], vec!["f"], vec![]),
            create_commit("c", vec!["a"], vec!["d"], vec![]),
            create_commit("b", vec!["a"], vec!["d"], vec![]),
            create_commit("a", vec![], vec!["b", "c", "e"], vec![]),
        ];

        calculate_graph_layout(&mut commits);

        // Main branch commits should be in column 0
        assert_eq!(commits[0].column, 0);
        assert_eq!(commits[2].column, 0);
        assert_eq!(commits[4].column, 0);
        assert_eq!(commits[5].column, 0);

        // Branch commits should be in other columns
        assert!(commits[1].column > 0);
        assert!(commits[3].column > 0);

        // Merge commits should have routes
        assert_eq!(commits[0].routes.len(), 1); // f merges e
        assert_eq!(commits[2].routes.len(), 1); // d merges c
    }

    #[test]
    fn test_octopus_merge() {
        // Merge commit with three parents
        // a <- b <- e (main, octopus merge)
        //   <- c ---^
        //   <- d ---^
        let mut commits = vec![
            create_commit("e", vec!["b", "c", "d"], vec![], vec!["main"]),
            create_commit("d", vec!["a"], vec!["e"], vec![]),
            create_commit("c", vec!["a"], vec!["e"], vec![]),
            create_commit("b", vec!["a"], vec!["e"], vec![]),
            create_commit("a", vec![], vec!["b", "c", "d"], vec![]),
        ];

        calculate_graph_layout(&mut commits);

        // Main branch should be in column 0
        assert_eq!(commits[0].column, 0);
        assert_eq!(commits[3].column, 0);
        assert_eq!(commits[4].column, 0);

        // Octopus merge should have 2 routes (to 2nd and 3rd parents)
        assert_eq!(commits[0].routes.len(), 2);
    }

    #[test]
    fn test_criss_cross_merge() {
        // Criss-cross merge pattern:
        // a <- b <- d <- f (main)
        //   ^  |    ^    |
        //   |  v    |    v
        //   <- c <- e ---^
        let mut commits = vec![
            create_commit("f", vec!["d", "e"], vec![], vec!["main"]),
            create_commit("e", vec!["c", "d"], vec!["f"], vec![]),
            create_commit("d", vec!["b", "c"], vec!["f", "e"], vec![]),
            create_commit("c", vec!["a", "b"], vec!["d", "e"], vec![]),
            create_commit("b", vec!["a"], vec!["d", "c"], vec![]),
            create_commit("a", vec![], vec!["b", "c"], vec![]),
        ];

        calculate_graph_layout(&mut commits);

        // Main branch should be in column 0
        assert_eq!(commits[0].column, 0);
        assert_eq!(commits[2].column, 0);
        assert_eq!(commits[4].column, 0);
        assert_eq!(commits[5].column, 0);

        // Verify that routes exist for merge commits
        assert!(commits[0].routes.len() > 0);
        assert!(commits[1].routes.len() > 0);
        assert!(commits[2].routes.len() > 0);
        assert!(commits[3].routes.len() > 0);
    }

    #[test]
    fn test_long_lived_branches() {
        // Long-lived parallel branches:
        // a <- b <- c <- d (main)
        //   <- e <- f <- g (develop)
        let mut commits = vec![
            create_commit("g", vec!["f"], vec![], vec!["develop"]),
            create_commit("d", vec!["c"], vec![], vec!["main"]),
            create_commit("f", vec!["e"], vec!["g"], vec![]),
            create_commit("c", vec!["b"], vec!["d"], vec![]),
            create_commit("e", vec!["a"], vec!["f"], vec![]),
            create_commit("b", vec!["a"], vec!["c"], vec![]),
            create_commit("a", vec![], vec!["b", "e"], vec![]),
        ];

        calculate_graph_layout(&mut commits);

        // Main branch should be in column 0
        assert_eq!(commits[1].column, 0);
        assert_eq!(commits[3].column, 0);
        assert_eq!(commits[5].column, 0);
        assert_eq!(commits[6].column, 0);

        // Develop branch should be in column 1
        assert_eq!(commits[0].column, 1);
        assert_eq!(commits[2].column, 1);
        assert_eq!(commits[4].column, 1);
    }

    #[test]
    fn test_branch_head_without_children() {
        // New branch head that hasn't been integrated
        // a <- b (main)
        //   <- c (new-feature)
        let mut commits = vec![
            create_commit("c", vec!["a"], vec![], vec!["new-feature"]),
            create_commit("b", vec!["a"], vec![], vec!["main"]),
            create_commit("a", vec![], vec!["b", "c"], vec![]),
        ];

        calculate_graph_layout(&mut commits);

        // Main should be column 0
        assert_eq!(commits[1].column, 0);
        assert_eq!(commits[2].column, 0);

        // New feature should be in different column
        assert_eq!(commits[0].column, 1);
    }

    #[test]
    fn test_commit_with_multiple_children() {
        // Commit with multiple children (fork point)
        // a <- b (feature1)
        //   <- c (feature2)
        //   <- d (feature3)
        let mut commits = vec![
            create_commit("d", vec!["a"], vec![], vec!["feature3"]),
            create_commit("c", vec!["a"], vec![], vec!["feature2"]),
            create_commit("b", vec!["a"], vec![], vec!["feature1"]),
            create_commit("a", vec![], vec!["b", "c", "d"], vec![]),
        ];

        calculate_graph_layout(&mut commits);

        // All branches should get different columns
        let columns: HashSet<usize> = commits.iter().map(|c| c.column).collect();
        assert!(columns.len() >= 3); // At least 3 different columns used
    }

    #[test]
    fn test_no_main_branch() {
        // Repository without a main/master branch
        // a <- b (feature)
        //   <- c (develop)
        let mut commits = vec![
            create_commit("c", vec!["a"], vec![], vec!["develop"]),
            create_commit("b", vec!["a"], vec![], vec!["feature"]),
            create_commit("a", vec![], vec!["b", "c"], vec![]),
        ];

        calculate_graph_layout(&mut commits);

        // Without main branch, column 0 is not reserved
        // All commits should still get valid columns
        assert!(commits[0].column < 10);
        assert!(commits[1].column < 10);
        assert!(commits[2].column < 10);
    }

    #[test]
    fn test_routes_are_correctly_assigned() {
        // Test that routes correctly map merge relationships
        // a <- b <- d (main, merge)
        //   <- c ---^
        let mut commits = vec![
            create_commit("d", vec!["b", "c"], vec![], vec!["main"]),
            create_commit("c", vec!["a"], vec!["d"], vec![]),
            create_commit("b", vec!["a"], vec!["d"], vec![]),
            create_commit("a", vec![], vec!["b", "c"], vec![]),
        ];

        calculate_graph_layout(&mut commits);

        // Merge commit d should have exactly one route (from its column to c's column)
        assert_eq!(commits[0].routes.len(), 1);

        let route = &commits[0].routes[0];
        assert_eq!(route.from, commits[0].column);
        assert_eq!(route.to, commits[1].column);

        // Non-merge commits should have no routes
        assert_eq!(commits[1].routes.len(), 0);
        assert_eq!(commits[2].routes.len(), 0);
        assert_eq!(commits[3].routes.len(), 0);
    }

    #[test]
    fn test_deep_history() {
        // Test with a deeper history to ensure algorithm scales
        let mut commits = vec![];

        // Create a linear history of 20 commits
        for i in (0..20).rev() {
            let hash = format!("{}", i);
            let parent = if i > 0 { vec![format!("{}", i - 1)] } else { vec![] };
            let child = if i < 19 { vec![format!("{}", i + 1)] } else { vec![] };
            let branches = if i == 19 { vec!["main"] } else { vec![] };

            commits.push(create_commit(&hash, parent.iter().map(|s| s.as_str()).collect(), child.iter().map(|s| s.as_str()).collect(), branches));
        }

        calculate_graph_layout(&mut commits);

        // All commits in a linear history should be in column 0
        for commit in &commits {
            assert_eq!(commit.column, 0);
        }
    }
}
