//! Integration tests: exercise the crate only through its public API.

use toolkit::{calc, geometry, text};

#[test]
fn shapes_can_be_mixed_behind_the_trait() {
    let shapes: Vec<geometry::Shape> = vec![
        Box::new(geometry::Rect::new(2.0, 3.0)),
        Box::new(geometry::Rect::new(1.0, 4.0)),
        Box::new(geometry::Circle::new(0.0)),
    ];

    assert_eq!(geometry::total_area(&shapes), 10.0);
    let mut names = Vec::new();

    for shape in &shapes {
        names.push(shape.name());
    }

    assert_eq!(names, ["rect", "rect", "circle"]);
}

#[test]
fn calc_errors_work_with_the_question_mark_operator() {
    fn doubled(expression: calc::Expression) -> Result<f64, Box<dyn std::error::Error>> {
        return Ok(expression.evaluate()? * 2.0);
    }

    let sum = calc::Expression::new(2.0, calc::Operator::Add, 3.0);
    let impossible = calc::Expression::new(1.0, calc::Operator::Divide, 0.0);

    assert_eq!(doubled(sum).unwrap(), 10.0);
    assert_eq!(
        doubled(impossible).unwrap_err().to_string(),
        "division by zero"
    );
}

#[test]
fn written_text_converts_into_a_typed_expression() {
    let parsed: calc::Expression = "10 / 4".parse().unwrap();

    assert_eq!(
        parsed,
        calc::Expression::new(10.0, calc::Operator::Divide, 4.0)
    );
    assert_eq!(parsed.evaluate(), Ok(2.5));
}

#[test]
fn parsing_distinguishes_each_kind_of_failure() {
    assert_eq!(
        "2 ^ 3".parse::<calc::Expression>(),
        Err(calc::Error::UnknownOperator("^".into()))
    );
    assert_eq!(
        "x * 2".parse::<calc::Expression>(),
        Err(calc::Error::BadNumber("x".into()))
    );
    assert_eq!(
        "2 *".parse::<calc::Expression>(),
        Err(calc::Error::Malformed("2 *".into()))
    );
}

#[test]
fn modules_compose() {
    // Use the word count of the most common word as a calculator operand.
    let (word, count) = text::top_words("ha ha ha no", 1).remove(0);
    let doubled = calc::Expression::new(count as f64, calc::Operator::Multiply, 2.0);

    assert_eq!(word, "ha");
    assert_eq!(doubled.evaluate(), Ok(6.0));
}
