import Ajv from "ajv";
import { readFileSync } from "node:fs";
import { resolveTitleKind } from "./title";

const schemaPaths = {
  openrct2: new URL("../../schemas/openrct2-rpc.schema.json", import.meta.url),
  bbdoom: new URL("../../schemas/bbdoom-rpc.schema.json", import.meta.url),
};

const ajv = new Ajv({ strict: false, allErrors: true, validateFormats: false });
const validators = new Map<string, ReturnType<typeof ajv.compile>>();

function getValidator(titleId?: string, engine?: string) {
  const kind = resolveTitleKind(titleId, engine);
  const cached = validators.get(kind);
  if (cached) return cached;
  const schema = JSON.parse(readFileSync(schemaPaths[kind], "utf8"));
  const validate = ajv.compile(schema);
  validators.set(kind, validate);
  return validate;
}

export function validateRpcRequest(payload: unknown, options?: { titleId?: string; engine?: string }) {
  const validate = getValidator(options?.titleId, options?.engine);
  const valid = validate(payload);
  return {
    valid: !!valid,
    errors: validate.errors ?? [],
  };
}
