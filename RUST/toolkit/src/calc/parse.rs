//! Converting written text such as `"3 * 4"` into typed values.

use super::{Error, Expression, Operator};

/// The three pieces of a written `left operator right` expression.
///
/// Every piece is a slice of the text being parsed, so `'source` is the
/// lifetime of that text.
struct Tokens<'source> {
    left: &'source str,
    operator: &'source str,
    right: &'source str,
}

impl<'source> Tokens<'source> {
    fn split(source: &'source str) -> Result<Self, Error> {
        let parts: Vec<&'source str> = Vec::from_iter(source.split_whitespace());

        let &[left, operator, right] = parts.as_slice() else {
            return Err(Error::Malformed(source.to_string()));
        };

        return Ok(Self {
            left,
            operator,
            right,
        });
    }
}

fn parse_number(input: &str) -> Result<f64, Error> {
    return match input.parse::<f64>() {
        Ok(number) => Ok(number),
        Err(_) => Err(Error::BadNumber(input.to_string())),
    };
}

impl std::str::FromStr for Operator {
    type Err = Error;

    fn from_str(symbol: &str) -> Result<Self, Self::Err> {
        return match symbol {
            "+" => Ok(Operator::Add),
            "-" => Ok(Operator::Subtract),
            "*" => Ok(Operator::Multiply),
            "/" => Ok(Operator::Divide),
            other => Err(Error::UnknownOperator(other.to_string())),
        };
    }
}

impl std::str::FromStr for Expression {
    type Err = Error;

    fn from_str(source: &str) -> Result<Self, Self::Err> {
        let tokens = Tokens::split(source)?;
        let left = parse_number(tokens.left)?;
        let operator = tokens.operator.parse::<Operator>()?;
        let right = parse_number(tokens.right)?;

        return Ok(Expression::new(left, operator, right));
    }
}
