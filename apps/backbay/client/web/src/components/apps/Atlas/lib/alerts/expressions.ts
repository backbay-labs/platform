/**
 * Alert Expression DSL Parser
 *
 * Parses and evaluates alert conditions like:
 *   ETH.price > 3500
 *   BTC.volume_1h > 1000000
 *   CORR(BTC, ETH) < 0.7
 *   AGT_SENT.cost > 20
 *   PIPELINE("ETH Arb").runway < 2
 *   ETH.price crosses_above 3500
 */

// =============================================================================
// Types
// =============================================================================

export type Operator =
  | '>'
  | '<'
  | '>='
  | '<='
  | '=='
  | '!='
  | 'crosses_above'
  | 'crosses_below';

export type LogicalOperator = 'AND' | 'OR';

export interface PropertyAccess {
  type: 'property';
  instrument: string;
  property: string;
}

export interface FunctionCall {
  type: 'function';
  name: string;
  args: (string | number)[];
}

export interface Literal {
  type: 'literal';
  value: number;
}

export type Expression = PropertyAccess | FunctionCall | Literal;

export interface Comparison {
  type: 'comparison';
  left: Expression;
  operator: Operator;
  right: Expression;
}

export interface LogicalExpression {
  type: 'logical';
  operator: LogicalOperator;
  left: AlertCondition;
  right: AlertCondition;
}

export type AlertCondition = Comparison | LogicalExpression;

export interface ParseResult {
  success: boolean;
  condition?: AlertCondition;
  error?: string;
}

export interface EvaluationContext {
  getInstrumentValue: (instrument: string, property: string) => number | undefined;
  getCorrelation: (a: string, b: string) => number | undefined;
  getPipelineValue: (name: string, property: string) => number | undefined;
  getPortfolioValue: (property: string) => number | undefined;
  getPreviousValue?: (key: string) => number | undefined;
}

export interface EvaluationResult {
  triggered: boolean;
  values: Record<string, number | undefined>;
  error?: string;
}

// =============================================================================
// Tokenizer
// =============================================================================

type TokenType =
  | 'IDENTIFIER'
  | 'NUMBER'
  | 'STRING'
  | 'DOT'
  | 'LPAREN'
  | 'RPAREN'
  | 'COMMA'
  | 'OPERATOR'
  | 'LOGICAL'
  | 'EOF';

interface Token {
  type: TokenType;
  value: string;
  position: number;
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let pos = 0;

  while (pos < input.length) {
    // Skip whitespace
    if (/\s/.test(input[pos])) {
      pos++;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(input[pos]) || (input[pos] === '-' && /[0-9]/.test(input[pos + 1]))) {
      const start = pos;
      if (input[pos] === '-') pos++;
      while (pos < input.length && /[0-9.]/.test(input[pos])) {
        pos++;
      }
      tokens.push({ type: 'NUMBER', value: input.slice(start, pos), position: start });
      continue;
    }

    // Strings (quoted)
    if (input[pos] === '"') {
      const start = pos;
      pos++;
      while (pos < input.length && input[pos] !== '"') {
        pos++;
      }
      pos++; // consume closing quote
      tokens.push({ type: 'STRING', value: input.slice(start + 1, pos - 1), position: start });
      continue;
    }

    // Identifiers and keywords
    if (/[a-zA-Z_]/.test(input[pos])) {
      const start = pos;
      while (pos < input.length && /[a-zA-Z0-9_]/.test(input[pos])) {
        pos++;
      }
      const value = input.slice(start, pos);

      // Check for logical operators
      if (value === 'AND' || value === 'OR') {
        tokens.push({ type: 'LOGICAL', value, position: start });
      }
      // Check for comparison keywords
      else if (value === 'crosses_above' || value === 'crosses_below') {
        tokens.push({ type: 'OPERATOR', value, position: start });
      } else {
        tokens.push({ type: 'IDENTIFIER', value, position: start });
      }
      continue;
    }

    // Two-character operators
    if (input.slice(pos, pos + 2) === '>=' ||
        input.slice(pos, pos + 2) === '<=' ||
        input.slice(pos, pos + 2) === '==' ||
        input.slice(pos, pos + 2) === '!=') {
      tokens.push({ type: 'OPERATOR', value: input.slice(pos, pos + 2), position: pos });
      pos += 2;
      continue;
    }

    // Single-character tokens
    switch (input[pos]) {
      case '.':
        tokens.push({ type: 'DOT', value: '.', position: pos });
        break;
      case '(':
        tokens.push({ type: 'LPAREN', value: '(', position: pos });
        break;
      case ')':
        tokens.push({ type: 'RPAREN', value: ')', position: pos });
        break;
      case ',':
        tokens.push({ type: 'COMMA', value: ',', position: pos });
        break;
      case '>':
      case '<':
        tokens.push({ type: 'OPERATOR', value: input[pos], position: pos });
        break;
      default:
        throw new Error(`Unexpected character '${input[pos]}' at position ${pos}`);
    }
    pos++;
  }

  tokens.push({ type: 'EOF', value: '', position: pos });
  return tokens;
}

// =============================================================================
// Parser
// =============================================================================

class Parser {
  private tokens: Token[];
  private pos: number = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private current(): Token {
    return this.tokens[this.pos];
  }

  private advance(): Token {
    return this.tokens[this.pos++];
  }

  private expect(type: TokenType): Token {
    const token = this.current();
    if (token.type !== type) {
      throw new Error(`Expected ${type} but got ${token.type} at position ${token.position}`);
    }
    return this.advance();
  }

  parse(): AlertCondition {
    return this.parseLogical();
  }

  private parseLogical(): AlertCondition {
    let left: AlertCondition = this.parseComparison();

    while (this.current().type === 'LOGICAL') {
      const op = this.advance().value as LogicalOperator;
      const right: AlertCondition = this.parseComparison();
      left = {
        type: 'logical',
        operator: op,
        left,
        right,
      } as LogicalExpression;
    }

    return left;
  }

  private parseComparison(): Comparison {
    const left = this.parseExpression();
    const op = this.expect('OPERATOR').value as Operator;
    const right = this.parseExpression();

    return {
      type: 'comparison',
      left,
      operator: op,
      right,
    };
  }

  private parseExpression(): Expression {
    const token = this.current();

    // Number literal
    if (token.type === 'NUMBER') {
      this.advance();
      return { type: 'literal', value: parseFloat(token.value) };
    }

    // Identifier (could be property access or function call)
    if (token.type === 'IDENTIFIER') {
      const name = this.advance().value;

      // Function call
      if (this.current().type === 'LPAREN') {
        this.advance(); // consume '('
        const args: (string | number)[] = [];

        while (this.current().type !== 'RPAREN') {
          const argToken = this.current();
          if (argToken.type === 'IDENTIFIER') {
            args.push(this.advance().value);
          } else if (argToken.type === 'NUMBER') {
            args.push(parseFloat(this.advance().value));
          } else if (argToken.type === 'STRING') {
            args.push(this.advance().value);
          }

          if (this.current().type === 'COMMA') {
            this.advance();
          }
        }

        this.expect('RPAREN');
        return { type: 'function', name, args };
      }

      // Property access (INSTRUMENT.property)
      if (this.current().type === 'DOT') {
        this.advance(); // consume '.'
        const property = this.expect('IDENTIFIER').value;
        return { type: 'property', instrument: name, property };
      }

      // Standalone identifier treated as instrument with default property
      return { type: 'property', instrument: name, property: 'price' };
    }

    throw new Error(`Unexpected token ${token.type} at position ${token.position}`);
  }
}

// =============================================================================
// Public API
// =============================================================================

/**
 * Parse an alert expression string
 */
export function parseExpression(input: string): ParseResult {
  try {
    const tokens = tokenize(input);
    const parser = new Parser(tokens);
    const condition = parser.parse();
    return { success: true, condition };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown parse error',
    };
  }
}

/**
 * Evaluate an alert condition against a context
 */
export function evaluateCondition(
  condition: AlertCondition,
  context: EvaluationContext
): EvaluationResult {
  const values: Record<string, number | undefined> = {};

  try {
    const triggered = evalNode(condition, context, values);
    return { triggered, values };
  } catch (error) {
    return {
      triggered: false,
      values,
      error: error instanceof Error ? error.message : 'Unknown evaluation error',
    };
  }
}

function evalNode(
  node: AlertCondition,
  context: EvaluationContext,
  values: Record<string, number | undefined>
): boolean {
  if (node.type === 'logical') {
    const leftResult = evalNode(node.left, context, values);
    const rightResult = evalNode(node.right, context, values);

    if (node.operator === 'AND') {
      return leftResult && rightResult;
    } else {
      return leftResult || rightResult;
    }
  }

  // Comparison
  const leftValue = evalExpression(node.left, context, values);
  const rightValue = evalExpression(node.right, context, values);

  if (leftValue === undefined || rightValue === undefined) {
    return false;
  }

  switch (node.operator) {
    case '>':
      return leftValue > rightValue;
    case '<':
      return leftValue < rightValue;
    case '>=':
      return leftValue >= rightValue;
    case '<=':
      return leftValue <= rightValue;
    case '==':
      return leftValue === rightValue;
    case '!=':
      return leftValue !== rightValue;
    case 'crosses_above': {
      const prevKey = getExpressionKey(node.left);
      const prevValue = context.getPreviousValue?.(prevKey);
      if (prevValue === undefined) return false;
      return prevValue <= rightValue && leftValue > rightValue;
    }
    case 'crosses_below': {
      const prevKey = getExpressionKey(node.left);
      const prevValue = context.getPreviousValue?.(prevKey);
      if (prevValue === undefined) return false;
      return prevValue >= rightValue && leftValue < rightValue;
    }
  }
}

function evalExpression(
  expr: Expression,
  context: EvaluationContext,
  values: Record<string, number | undefined>
): number | undefined {
  switch (expr.type) {
    case 'literal':
      return expr.value;

    case 'property': {
      const value = context.getInstrumentValue(expr.instrument, expr.property);
      values[`${expr.instrument}.${expr.property}`] = value;
      return value;
    }

    case 'function': {
      if (expr.name === 'CORR' && expr.args.length === 2) {
        const value = context.getCorrelation(
          String(expr.args[0]),
          String(expr.args[1])
        );
        values[`CORR(${expr.args[0]}, ${expr.args[1]})`] = value;
        return value;
      }
      if (expr.name === 'PIPELINE' && expr.args.length >= 1) {
        // PIPELINE("name").property - property comes after
        const value = context.getPipelineValue(
          String(expr.args[0]),
          String(expr.args[1] || 'status')
        );
        values[`PIPELINE(${expr.args[0]})`] = value;
        return value;
      }
      if (expr.name === 'PORTFOLIO') {
        const value = context.getPortfolioValue(String(expr.args[0] || 'pnl_24h'));
        values[`PORTFOLIO.${expr.args[0] || 'pnl_24h'}`] = value;
        return value;
      }
      return undefined;
    }
  }
}

function getExpressionKey(expr: Expression): string {
  switch (expr.type) {
    case 'literal':
      return String(expr.value);
    case 'property':
      return `${expr.instrument}.${expr.property}`;
    case 'function':
      return `${expr.name}(${expr.args.join(', ')})`;
  }
}

/**
 * Format a condition for display
 */
export function formatCondition(condition: AlertCondition): string {
  if (condition.type === 'logical') {
    return `${formatCondition(condition.left)} ${condition.operator} ${formatCondition(condition.right)}`;
  }

  const left = formatExpression(condition.left);
  const right = formatExpression(condition.right);
  return `${left} ${condition.operator} ${right}`;
}

function formatExpression(expr: Expression): string {
  switch (expr.type) {
    case 'literal':
      return String(expr.value);
    case 'property':
      return `${expr.instrument}.${expr.property}`;
    case 'function':
      return `${expr.name}(${expr.args.map((a) => (typeof a === 'string' ? `"${a}"` : a)).join(', ')})`;
  }
}
