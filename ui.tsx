import { Children, type ReactNode } from "react";
export function nodes(children: ReactNode[]) {
  const content = Children.toArray(children).filter((x) => x !== "");
  return content.length ? content : null;
}
export type Translate = (key: string) => string;
export type Button = (
  action: string,
  children: ReactNode,
  style?: string,
  label?: string,
) => ReactNode;
export type Field = (
  name: string,
  value: string | number,
  type?: string,
  options?: React.InputHTMLAttributes<HTMLInputElement>,
) => ReactNode;
