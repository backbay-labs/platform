export interface SuccessResponse<T> {
  data: T;
}

export function success<T>(data: T): SuccessResponse<T> {
  return { data };
}

