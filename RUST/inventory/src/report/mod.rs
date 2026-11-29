//! Summaries and low-stock listings of a warehouse.

mod low_stock;
mod summary;

#[cfg(test)]
mod tests;

pub use low_stock::low_stock;
pub use summary::{Summary, summarize};
