use super::*;

const ALL_OPERATORS: [Operator; 4] = [
    Operator::Add,
    Operator::Subtract,
    Operator::Multiply,
    Operator::Divide,
];

// ---------- typed expressions ----------

#[test]
fn applies_every_operator() {
    assert_eq!(Operator::Add.apply(6.0, 3.0), Ok(9.0));
    assert_eq!(Operator::Subtract.apply(6.0, 3.0), Ok(3.0));
    assert_eq!(Operator::Multiply.apply(6.0, 3.0), Ok(18.0));
    assert_eq!(Operator::Divide.apply(6.0, 3.0), Ok(2.0));
}

#[test]
fn evaluates_expressions() {
    assert_eq!(
        Expression::new(6.0, Operator::Multiply, 7.0).evaluate(),
        Ok(42.0)
    );
    assert_eq!(
        Expression::new(10.0, Operator::Divide, 4.0).evaluate(),
        Ok(2.5)
    );
    assert_eq!(
        Expression::new(1.5, Operator::Add, -0.5).evaluate(),
        Ok(1.0)
    );
}

#[test]
fn division_by_zero_is_an_error() {
    assert_eq!(Operator::Divide.apply(1.0, 0.0), Err(Error::DivideByZero));
    assert_eq!(
        Expression::new(1.0, Operator::Divide, 0.0).evaluate(),
        Err(Error::DivideByZero)
    );
}

#[test]
fn only_division_by_zero_fails() {
    for operator in ALL_OPERATORS {
        let outcome = Expression::new(5.0, operator, 0.0).evaluate();

        assert_eq!(outcome.is_err(), operator == Operator::Divide);
    }
}

#[test]
fn expressions_display_as_written_arithmetic() {
    assert_eq!(
        Expression::new(3.0, Operator::Add, 4.0).to_string(),
        "3 + 4"
    );
    assert_eq!(
        Expression::new(2.5, Operator::Divide, -1.0).to_string(),
        "2.5 / -1"
    );
}

// ---------- parsing written text ----------

#[test]
fn every_operator_parses_back_from_its_symbol() {
    for operator in ALL_OPERATORS {
        assert_eq!(operator.symbol().parse(), Ok(operator));
        assert_eq!(operator.to_string(), operator.symbol());
    }
}

#[test]
fn rejects_unknown_operator() {
    assert_eq!(
        "^".parse::<Operator>(),
        Err(Error::UnknownOperator("^".into()))
    );
}

#[test]
fn parses_written_expressions() {
    assert_eq!(
        "6 * 7".parse(),
        Ok(Expression::new(6.0, Operator::Multiply, 7.0))
    );
}

#[test]
fn parsing_tolerates_extra_whitespace() {
    assert_eq!(
        "   3   -   1  ".parse(),
        Ok(Expression::new(3.0, Operator::Subtract, 1.0))
    );
}

#[test]
fn displayed_expressions_parse_back_to_themselves() {
    let original = Expression::new(1.5, Operator::Subtract, -4.0);

    assert_eq!(original.to_string().parse(), Ok(original));
}

#[test]
fn reports_bad_numbers_on_either_side() {
    assert_eq!(
        "x * 2".parse::<Expression>(),
        Err(Error::BadNumber("x".into()))
    );
    assert_eq!(
        "2 * y".parse::<Expression>(),
        Err(Error::BadNumber("y".into()))
    );
}

#[test]
fn reports_malformed_text() {
    for source in ["", "3", "3 +", "1 + 2 + 3", "3+4"] {
        assert_eq!(
            source.parse::<Expression>(),
            Err(Error::Malformed(source.into())),
            "{source:?}"
        );
    }
}

#[test]
fn error_messages() {
    assert_eq!(Error::DivideByZero.to_string(), "division by zero");
    assert_eq!(
        Error::UnknownOperator("^".into()).to_string(),
        "unknown operator '^'"
    );
    assert_eq!(
        Error::BadNumber("x".into()).to_string(),
        "not a number: 'x'"
    );
    assert_eq!(
        Error::Malformed("3".into()).to_string(),
        "expected 'left operator right', got '3'"
    );
}

#[test]
fn constructor_stores_both_operands_and_the_operator() {
    let expression = Expression::new(8.0, Operator::Subtract, 3.0);

    assert_eq!(expression.left(), 8.0);
    assert_eq!(expression.operator(), Operator::Subtract);
    assert_eq!(expression.right(), 3.0);
}
