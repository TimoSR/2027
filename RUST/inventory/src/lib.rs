//! A small warehouse inventory, one module per topic.
//!
//! - [`pricing`]: money in whole cents and discounts behind a common trait
//! - [`stock`]: items, their SKUs and the warehouse that holds them
//! - [`report`]: summaries and low-stock listings of a warehouse

pub mod pricing;
pub mod report;
pub mod stock;
