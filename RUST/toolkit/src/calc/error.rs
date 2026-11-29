#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Error {
    DivideByZero,
    UnknownOperator(String),
    BadNumber(String),
    /// The text was not of the form `left operator right`.
    Malformed(String),
}

impl std::fmt::Display for Error {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        return match self {
            Error::DivideByZero => write!(formatter, "division by zero"),
            Error::UnknownOperator(symbol) => write!(formatter, "unknown operator '{symbol}'"),
            Error::BadNumber(input) => write!(formatter, "not a number: '{input}'"),
            Error::Malformed(text) => {
                write!(formatter, "expected 'left operator right', got '{text}'")
            }
        };
    }
}

impl std::error::Error for Error {}
