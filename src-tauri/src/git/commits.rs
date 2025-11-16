use std::collections::HashMap;
use std::time::Instant;
use crate::models::GitCommit;
use crate::graph::calculate_graph_layout;

pub fn get_head_commit(repo_path: String, hash_length: usize) -> Result<Option<String>, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    let head_oid = repo.head()
        .ok()
        .and_then(|head| head.target());

    if let Some(oid) = head_oid {
        let hash = format!("{}", oid);
        let hash_short = if hash_length > 0 && hash_length < hash.len() {
            hash[..hash_length].to_string()
        } else {
            hash
        };
        Ok(Some(hash_short))
    } else {
        Ok(None)
    }
}

pub fn get_commits(repo_path: String, hash_length: usize) -> Result<Vec<GitCommit>, String> {
    println!("\n========== Loading repo: {} ==========", repo_path);
    let start = Instant::now();

    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;
    println!("Open repo: {:?}", start.elapsed());

    let t1 = Instant::now();
    let references = repo.references()
        .map_err(|e| format!("Failed to get references: {}", e))?;

    let mut all_oids = std::collections::HashSet::new();
    let mut branch_map: HashMap<git2::Oid, Vec<String>> = HashMap::new();
    let mut branch_heads = Vec::new();

    // Collect all branch heads
    for reference in references {
        let reference = reference.map_err(|e| format!("Failed to get reference: {}", e))?;

        if reference.is_branch() || reference.is_remote() {
            let branch_name = reference.shorthand().unwrap_or("").to_string();

            if let Some(oid) = reference.target() {
                branch_map.entry(oid).or_insert_with(Vec::new).push(branch_name);
                branch_heads.push(oid);
            }
        }
    }

    // Also include HEAD if it's detached (not on any branch)
    if let Ok(head) = repo.head() {
        if let Some(head_oid) = head.target() {
            // Always include HEAD to show orphaned commits
            if !branch_heads.contains(&head_oid) {
                branch_heads.push(head_oid);
            }
        }
    }

    println!("Collect branches: {:?}", t1.elapsed());

    let t2 = Instant::now();
    // Single revwalk for all branches
    let mut revwalk = repo.revwalk()
        .map_err(|e| format!("Failed to create revwalk: {}", e))?;

    revwalk.set_sorting(git2::Sort::TOPOLOGICAL | git2::Sort::TIME)
        .map_err(|e| format!("Failed to set sorting: {}", e))?;

    for head in branch_heads {
        revwalk.push(head)
            .map_err(|e| format!("Failed to push branch head: {}", e))?;
    }

    for oid in revwalk {
        if let Ok(oid) = oid {
            all_oids.insert(oid);
        }
    }
    println!("Revwalk: {:?}", t2.elapsed());

    let t3 = Instant::now();
    let mut commit_map: HashMap<git2::Oid, GitCommit> = HashMap::with_capacity(all_oids.len());
    let mut parent_child_map: HashMap<git2::Oid, Vec<git2::Oid>> = HashMap::with_capacity(all_oids.len());
    let mut oid_to_hash: HashMap<git2::Oid, String> = HashMap::with_capacity(all_oids.len());

    // Pre-compute all hash strings once
    for oid in &all_oids {
        let hash = format!("{}", oid);
        let hash_short = if hash_length > 0 && hash_length < hash.len() {
            hash[..hash_length].to_string()
        } else {
            hash
        };
        oid_to_hash.insert(*oid, hash_short);
    }
    println!("Hash pre-compute: {:?}", t3.elapsed());

    let t4 = Instant::now();
    for oid in &all_oids {
        let commit = repo.find_commit(*oid)
            .map_err(|e| format!("Failed to find commit: {}", e))?;

        let hash = oid_to_hash.get(oid).unwrap().clone();
        let branches = branch_map.get(oid).cloned().unwrap_or_default();

        let parents: Vec<String> = commit.parent_ids()
            .filter_map(|p_oid| oid_to_hash.get(&p_oid).cloned())
            .collect();

        // Track parent-child relationships
        for parent_oid in commit.parent_ids() {
            parent_child_map.entry(parent_oid).or_insert_with(Vec::new).push(*oid);
        }

        commit_map.insert(*oid, GitCommit {
            hash,
            message: commit.message().unwrap_or("").to_string(),
            author: commit.author().name().unwrap_or("").to_string(),
            email: commit.author().email().unwrap_or("").to_string(),
            timestamp: commit.time().seconds(),
            branches,
            parents,
            children: Vec::new(),
            column: 0,
            routes: Vec::new(),
        });
    }
    println!("Build commit map: {:?}", t4.elapsed());

    let t5 = Instant::now();
    // Populate children using pre-computed hashes
    for (parent_oid, child_oids) in parent_child_map {
        if let Some(parent_commit) = commit_map.get_mut(&parent_oid) {
            parent_commit.children = child_oids.iter()
                .filter_map(|oid| oid_to_hash.get(oid).cloned())
                .collect();
        }
    }
    println!("Populate children: {:?}", t5.elapsed());

    let t6 = Instant::now();
    let mut commits: Vec<GitCommit> = commit_map.into_values().collect();
    commits.sort_unstable_by_key(|c| std::cmp::Reverse(c.timestamp));
    println!("Sort: {:?}", t6.elapsed());

    let t7 = Instant::now();
    calculate_graph_layout(&mut commits);
    println!("Graph layout: {:?}", t7.elapsed());

    println!("TOTAL TIME: {:?}", start.elapsed());
    Ok(commits)
}

pub fn commit_changes(
    repo_path: String,
    message: String,
    description: String,
    author_name: Option<String>,
    author_email: Option<String>,
    allow_empty: Option<bool>,
) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Get the current index (which should already have staged files)
    let mut index = repo.index()
        .map_err(|e| format!("Failed to get index: {}", e))?;

    // Don't add all changes - only commit what's already staged
    // index.add_all(["*"].iter(), git2::IndexAddOption::DEFAULT, None)
    //     .map_err(|e| format!("Failed to add files: {}", e))?;

    index.write()
        .map_err(|e| format!("Failed to write index: {}", e))?;

    // Create tree from index
    let tree_oid = index.write_tree()
        .map_err(|e| format!("Failed to write tree: {}", e))?;

    let tree = repo.find_tree(tree_oid)
        .map_err(|e| format!("Failed to find tree: {}", e))?;

    // Get signature - use provided name/email if available, otherwise fall back to git config
    let signature = if let (Some(name), Some(email)) = (author_name, author_email) {
        git2::Signature::now(&name, &email)
            .map_err(|e| format!("Failed to create signature: {}", e))?
    } else {
        repo.signature()
            .map_err(|e| format!("Failed to get signature: {}", e))?
    };

    // Get HEAD commit as parent
    let parent_commit = repo.head()
        .ok()
        .and_then(|head| head.target())
        .and_then(|oid| repo.find_commit(oid).ok());

    // Check if this would be an empty commit (tree same as parent)
    if !allow_empty.unwrap_or(false) {
        if let Some(ref parent) = parent_commit {
            if parent.tree_id() == tree_oid {
                return Err("No changes added to commit. Use allow_empty to create an empty commit.".to_string());
            }
        }
    }

    // Build full commit message
    let full_message = if description.is_empty() {
        message.clone()
    } else {
        format!("{}\n\n{}", message, description)
    };

    // Create commit
    let commit_oid = if let Some(parent) = parent_commit {
        repo.commit(
            Some("HEAD"),
            &signature,
            &signature,
            &full_message,
            &tree,
            &[&parent],
        )
    } else {
        // Initial commit (no parent)
        repo.commit(
            Some("HEAD"),
            &signature,
            &signature,
            &full_message,
            &tree,
            &[],
        )
    }.map_err(|e| format!("Failed to create commit: {}", e))?;

    Ok(format!("{}", commit_oid))
}
