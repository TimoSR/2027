use std::fmt;

/// Priority level for a task.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Priority {
    Low,
    Medium,
    High,
}

impl fmt::Display for Priority {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let label = match self {
            Priority::Low => "LOW",
            Priority::Medium => "MED",
            Priority::High => "HIGH",
        };
        write!(f, "{label}")
    }
}

/// Errors returned by [`TaskList`] operations.
#[derive(Debug, PartialEq, Eq)]
pub enum TaskError {
    EmptyTitle,
    NotFound(u32),
}

impl fmt::Display for TaskError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            TaskError::EmptyTitle => write!(f, "task title cannot be empty"),
            TaskError::NotFound(id) => write!(f, "task #{id} not found"),
        }
    }
}

impl std::error::Error for TaskError {}

/// A single task item.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Task {
    pub id: u32,
    pub title: String,
    pub priority: Priority,
    pub completed: bool,
}

impl fmt::Display for Task {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let status = if self.completed { "x" } else { " " };
        write!(
            f,
            "[{status}] #{} ({}) {}",
            self.id, self.priority, self.title
        )
    }
}

/// An in-memory collection of tasks.
#[derive(Debug, Default)]
pub struct TaskList {
    next_id: u32,
    tasks: Vec<Task>,
}

impl TaskList {
    pub fn new() -> Self {
        Self {
            next_id: 1,
            tasks: Vec::new(),
        }
    }

    pub fn add(&mut self, title: impl Into<String>, priority: Priority) -> Result<u32, TaskError> {
        let title = title.into();
        if title.trim().is_empty() {
            return Err(TaskError::EmptyTitle);
        }

        let id = self.next_id;
        self.next_id += 1;
        self.tasks.push(Task {
            id,
            title,
            priority,
            completed: false,
        });
        Ok(id)
    }

    pub fn complete(&mut self, id: u32) -> Result<&Task, TaskError> {
        let task = self
            .tasks
            .iter_mut()
            .find(|t| t.id == id)
            .ok_or(TaskError::NotFound(id))?;
        task.completed = true;
        Ok(task)
    }

    pub fn tasks(&self) -> &[Task] {
        &self.tasks
    }

    pub fn pending(&self) -> impl Iterator<Item = &Task> {
        self.tasks.iter().filter(|t| !t.completed)
    }

    pub fn completed_count(&self) -> usize {
        self.tasks.iter().filter(|t| t.completed).count()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn add_and_complete_task() {
        let mut list = TaskList::new();
        let id = list.add("Write Rust tests", Priority::High).unwrap();
        assert_eq!(id, 1);
        assert_eq!(list.completed_count(), 0);

        let completed = list.complete(id).unwrap();
        assert!(completed.completed);
        assert_eq!(list.completed_count(), 1);
    }

    #[test]
    fn reject_empty_title() {
        let mut list = TaskList::new();
        assert_eq!(list.add("   ", Priority::Low), Err(TaskError::EmptyTitle));
    }

    #[test]
    fn completing_missing_task_returns_error() {
        let mut list = TaskList::new();
        assert_eq!(list.complete(99), Err(TaskError::NotFound(99)));
    }

    #[test]
    fn pending_filters_completed_tasks() {
        let mut list = TaskList::new();
        let first = list.add("First", Priority::Low).unwrap();
        list.add("Second", Priority::Medium).unwrap();
        list.complete(first).unwrap();

        let pending_titles: Vec<&str> = list.pending().map(|t| t.title.as_str()).collect();
        assert_eq!(pending_titles, vec!["Second"]);
    }
}
