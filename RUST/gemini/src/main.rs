use rust_demo::{Priority, TaskList};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut tasks = TaskList::new();

    let id1 = tasks.add("Set up Rust workspace", Priority::High)?;
    let _id2 = tasks.add("Explore ownership and borrowing", Priority::Medium)?;
    let _id3 = tasks.add("Run cargo test", Priority::Low)?;

    tasks.complete(id1)?;

    println!("=== Rust Demo: Task List ===");
    for task in tasks.tasks() {
        println!("  {task}");
    }

    println!(
        "\nSummary: {}/{} completed, {} pending.",
        tasks.completed_count(),
        tasks.tasks().len(),
        tasks.pending().count(),
    );

    if let Err(err) = tasks.complete(999) {
        println!("Handled expected error: {err}");
    }

    Ok(())
}
