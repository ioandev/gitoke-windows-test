pub fn merge_branch(
    repo_path: String,
    branch_name: String,
    squash: bool,
    auto_commit: bool,
    fast_forward: Option<bool>,
    allow_unrelated_histories: Option<bool>,
    custom_message: Option<String>,
) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Get the current branch
    let head = repo.head()
        .map_err(|e| format!("Failed to get HEAD: {}", e))?;
    let head_commit = head.peel_to_commit()
        .map_err(|e| format!("Failed to get HEAD commit: {}", e))?;

    // Find the branch to merge
    let merge_branch = repo.find_branch(&branch_name, git2::BranchType::Local)
        .map_err(|e| format!("Failed to find branch '{}': {}", branch_name, e))?;

    let merge_commit = merge_branch.get().peel_to_commit()
        .map_err(|e| format!("Failed to get branch commit: {}", e))?;

    // Create annotated commit for merge analysis
    let annotated_commit = repo.find_annotated_commit(merge_commit.id())
        .map_err(|e| format!("Failed to find annotated commit: {}", e))?;

    // Perform merge analysis
    let merge_analysis = repo.merge_analysis(&[&annotated_commit])
        .map_err(|e| format!("Failed to analyze merge: {}", e))?;

    if merge_analysis.0.is_up_to_date() {
        return Ok("Already up to date".to_string());
    }

    // Check if fast-forward is possible and desired
    let allow_ff = fast_forward.unwrap_or(true); // Default to allowing fast-forward
    let force_no_ff = fast_forward == Some(false); // Explicitly force merge commit

    if merge_analysis.0.is_fast_forward() && allow_ff && !squash && !force_no_ff {
        // Fast-forward merge
        let refname = format!("refs/heads/{}",
            head.shorthand().ok_or_else(|| "Failed to get branch name".to_string())?);
        let mut reference = repo.find_reference(&refname)
            .map_err(|e| format!("Failed to find reference: {}", e))?;
        reference.set_target(merge_commit.id(), "Fast-forward merge")
            .map_err(|e| format!("Failed to update reference: {}", e))?;
        repo.checkout_head(Some(git2::build::CheckoutBuilder::default().force()))
            .map_err(|e| format!("Failed to checkout: {}", e))?;
        return Ok(format!("Fast-forward merged '{}'", branch_name));
    }

    // Normal merge
    let mut merge_opts = git2::MergeOptions::new();

    // Configure merge options
    if squash {
        merge_opts.fail_on_conflict(true);
    }

    // Handle unrelated histories
    // Note: git2-rs doesn't have a direct equivalent to --allow-unrelated-histories
    // but we can work around conflicts if this flag is set
    let allow_unrelated = allow_unrelated_histories.unwrap_or(false);

    repo.merge(&[&annotated_commit], Some(&mut merge_opts), None)
        .map_err(|e| {
            let err_msg = format!("{}", e);
            if err_msg.contains("unrelated") && !allow_unrelated {
                format!("Refusing to merge unrelated histories. Enable 'Allow unrelated histories' option to proceed.")
            } else {
                format!("Failed to merge: {}", e)
            }
        })?;

    // Check for conflicts
    let index = repo.index()
        .map_err(|e| format!("Failed to get index: {}", e))?;

    if index.has_conflicts() {
        return Err("Merge conflicts detected. Please resolve conflicts manually.".to_string());
    }

    if auto_commit {
        // Create merge commit
        let mut index = repo.index()
            .map_err(|e| format!("Failed to get index: {}", e))?;

        let tree_oid = index.write_tree()
            .map_err(|e| format!("Failed to write tree: {}", e))?;
        let tree = repo.find_tree(tree_oid)
            .map_err(|e| format!("Failed to find tree: {}", e))?;

        let signature = repo.signature()
            .map_err(|e| format!("Failed to get signature: {}", e))?;

        // Use custom message if provided, otherwise generate default
        let message = if let Some(custom_msg) = custom_message {
            custom_msg
        } else if squash {
            format!("Merge branch '{}' (squashed)", branch_name)
        } else {
            format!("Merge branch '{}'", branch_name)
        };

        let parents = if squash {
            vec![&head_commit]
        } else {
            vec![&head_commit, &merge_commit]
        };

        repo.commit(
            Some("HEAD"),
            &signature,
            &signature,
            &message,
            &tree,
            &parents,
        ).map_err(|e| format!("Failed to create commit: {}", e))?;

        // Cleanup merge state
        repo.cleanup_state()
            .map_err(|e| format!("Failed to cleanup state: {}", e))?;

        Ok(format!("Successfully merged and committed '{}'", branch_name))
    } else {
        Ok(format!("Merged '{}' without committing. Please commit the merge manually.", branch_name))
    }
}

pub fn revert_commit(
    repo_path: String,
    commit_hash: String,
    auto_commit: bool,
) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Find the commit to revert
    let obj = repo.revparse_single(&commit_hash)
        .map_err(|e| format!("Failed to find commit: {}", e))?;

    let commit_to_revert = obj.peel_to_commit()
        .map_err(|e| format!("Failed to get commit: {}", e))?;

    // Get HEAD commit
    let head = repo.head()
        .map_err(|e| format!("Failed to get HEAD: {}", e))?;
    let head_commit = head.peel_to_commit()
        .map_err(|e| format!("Failed to get HEAD commit: {}", e))?;

    // Perform the revert
    repo.revert(&commit_to_revert, None)
        .map_err(|e| format!("Failed to revert commit: {}", e))?;

    // Check for conflicts
    let index = repo.index()
        .map_err(|e| format!("Failed to get index: {}", e))?;

    if index.has_conflicts() {
        return Err("Revert conflicts detected. Please resolve conflicts manually.".to_string());
    }

    if auto_commit {
        // Create revert commit
        let mut index = repo.index()
            .map_err(|e| format!("Failed to get index: {}", e))?;

        let tree_oid = index.write_tree()
            .map_err(|e| format!("Failed to write tree: {}", e))?;
        let tree = repo.find_tree(tree_oid)
            .map_err(|e| format!("Failed to find tree: {}", e))?;

        let signature = repo.signature()
            .map_err(|e| format!("Failed to get signature: {}", e))?;

        // Create revert commit message
        let commit_message = commit_to_revert.message().unwrap_or("(no message)");
        let message = format!("Revert \"{}\"\n\nThis reverts commit {}.",
            commit_message.lines().next().unwrap_or(commit_message),
            commit_to_revert.id()
        );

        repo.commit(
            Some("HEAD"),
            &signature,
            &signature,
            &message,
            &tree,
            &[&head_commit],
        ).map_err(|e| format!("Failed to create commit: {}", e))?;

        // Cleanup revert state
        repo.cleanup_state()
            .map_err(|e| format!("Failed to cleanup state: {}", e))?;

        Ok(format!("Successfully reverted commit {}", commit_hash))
    } else {
        Ok(format!("Reverted commit {} without committing. Please review and commit manually.", commit_hash))
    }
}

pub fn cherry_pick_commit(
    repo_path: String,
    commit_hash: String,
    auto_commit: bool,
) -> Result<String, String> {
    let repo = git2::Repository::open(&repo_path)
        .map_err(|e| format!("Failed to open repository: {}", e))?;

    // Find the commit to cherry-pick
    let obj = repo.revparse_single(&commit_hash)
        .map_err(|e| format!("Failed to find commit: {}", e))?;

    let commit_to_pick = obj.peel_to_commit()
        .map_err(|e| format!("Failed to get commit: {}", e))?;

    // Get HEAD commit
    let head = repo.head()
        .map_err(|e| format!("Failed to get HEAD: {}", e))?;
    let head_commit = head.peel_to_commit()
        .map_err(|e| format!("Failed to get HEAD commit: {}", e))?;

    // Perform the cherry-pick
    repo.cherrypick(&commit_to_pick, None)
        .map_err(|e| format!("Failed to cherry-pick commit: {}", e))?;

    // Check for conflicts
    let index = repo.index()
        .map_err(|e| format!("Failed to get index: {}", e))?;

    if index.has_conflicts() {
        return Err("Cherry-pick conflicts detected. Please resolve conflicts manually.".to_string());
    }

    if auto_commit {
        // Create cherry-pick commit
        let mut index = repo.index()
            .map_err(|e| format!("Failed to get index: {}", e))?;

        let tree_oid = index.write_tree()
            .map_err(|e| format!("Failed to write tree: {}", e))?;
        let tree = repo.find_tree(tree_oid)
            .map_err(|e| format!("Failed to find tree: {}", e))?;

        let signature = repo.signature()
            .map_err(|e| format!("Failed to get signature: {}", e))?;

        // Use the original commit message
        let commit_message = commit_to_pick.message()
            .unwrap_or("(no message)")
            .to_string();

        repo.commit(
            Some("HEAD"),
            &signature,
            &signature,
            &commit_message,
            &tree,
            &[&head_commit],
        ).map_err(|e| format!("Failed to create commit: {}", e))?;

        // Cleanup cherry-pick state
        repo.cleanup_state()
            .map_err(|e| format!("Failed to cleanup state: {}", e))?;

        Ok(format!("Successfully cherry-picked commit {}", commit_hash))
    } else {
        Ok(format!("Cherry-picked commit {} without committing. Please review and commit manually.", commit_hash))
    }
}
