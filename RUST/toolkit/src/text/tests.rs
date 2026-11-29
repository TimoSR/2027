use super::*;

fn pairs(expected: &[(&str, usize)]) -> Vec<(String, usize)> {
    let mut owned = Vec::new();

    for (word, count) in expected {
        owned.push((word.to_string(), *count));
    }

    return owned;
}

#[test]
fn empty_text_has_no_words() {
    assert!(word_freq("").is_empty());
    assert!(word_freq("  ... !!! ").is_empty());
}

#[test]
fn counts_words() {
    assert_eq!(word_freq("a b a"), pairs(&[("a", 2), ("b", 1)]));
}

#[test]
fn ignores_case_and_punctuation() {
    assert_eq!(
        word_freq("Dog, dog! DOG? cat."),
        pairs(&[("dog", 3), ("cat", 1)])
    );
}

#[test]
fn ties_are_sorted_alphabetically() {
    assert_eq!(
        word_freq("pear apple fig"),
        pairs(&[("apple", 1), ("fig", 1), ("pear", 1)])
    );
}

#[test]
fn top_words_limits_the_result() {
    let text = "the quick brown fox jumps over the lazy dog. The dog sleeps.";
    assert_eq!(
        top_words(text, 3),
        pairs(&[("the", 3), ("dog", 2), ("brown", 1)])
    );
}

#[test]
fn top_words_handles_n_larger_than_word_count() {
    assert_eq!(top_words("one two", 10).len(), 2);
    assert!(top_words("one two", 0).is_empty());
}

#[test]
fn longest_word_of_empty_text_is_none() {
    assert_eq!(longest_word("", &[]), None);
    assert_eq!(longest_word("?! ...", &[]), None);
}

#[test]
fn longest_word_picks_the_first_of_equal_length() {
    assert_eq!(longest_word("the quick brown fox", &[]), Some("quick"));
}

#[test]
fn longest_word_skips_stop_words_ignoring_case() {
    assert_eq!(
        longest_word("the Quick brown fox", &["quick"]),
        Some("brown")
    );

    assert_eq!(longest_word("only", &["only"]), None);
}

#[test]
fn longest_word_borrows_from_the_text_not_the_stop_words() {
    let text = String::from("alpha be");
    let longest = {
        let stop_words = vec!["be"];
        longest_word(&text, &stop_words)
    }; // stop_words is gone here; the result is still valid.

    assert_eq!(longest, Some("alpha"));
}

#[test]
fn split_words_breaks_on_anything_that_is_not_a_letter_or_digit() {
    assert_eq!(
        words::split_words("Hi, there! 42 times"),
        ["Hi", "there", "42", "times"]
    );
}

#[test]
fn split_words_handles_edges_and_empty_text() {
    assert_eq!(words::split_words("  word"), ["word"]);
    assert_eq!(words::split_words("word  "), ["word"]);
    assert!(words::split_words("").is_empty());
    assert!(words::split_words(" ,. ").is_empty());
}

#[test]
fn split_words_keeps_non_ascii_letters_together() {
    assert_eq!(
        words::split_words("smørrebrød på æble"),
        ["smørrebrød", "på", "æble"]
    );
}
