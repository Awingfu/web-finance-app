import { Form, InputGroup } from "react-bootstrap";
import { clamp, formatStateValue } from "../utils";

interface NumberFieldProps {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
  prefix?: string;
  suffix?: string;
  min?: number;
  max?: number;
  /** Drops anything after the decimal point */
  whole?: boolean;
  className?: string;
}

/** A labelled number input that keeps its value between min and max. */
const NumberField = ({
  id,
  label,
  value,
  onChange,
  prefix,
  suffix,
  min = 0,
  max = 1_000_000_000,
  whole = false,
  className,
}: NumberFieldProps) => (
  <Form.Group controlId={id} className={className}>
    <Form.Label>{label}</Form.Label>
    <InputGroup>
      {prefix && <InputGroup.Text>{prefix}</InputGroup.Text>}
      <Form.Control
        type="number"
        onWheel={(e) => e.currentTarget.blur()}
        value={formatStateValue(value)}
        onChange={(e) => {
          const parsed = whole
            ? parseInt(e.target.value)
            : parseFloat(e.target.value);
          onChange(clamp(parsed, min, max));
        }}
      />
      {suffix && <InputGroup.Text>{suffix}</InputGroup.Text>}
    </InputGroup>
  </Form.Group>
);

export default NumberField;
