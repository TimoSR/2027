//! Word statistics for plain text.

mod freq;
mod longest;
mod words;

#[cfg(test)]
mod tests;

pub use freq::{top_words, word_freq};
pub use longest::longest_word;
