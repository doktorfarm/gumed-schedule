import { createElement, Fragment, type ReactNode } from "react";
/** Joins fixed parts of a view; returns null when there is nothing to show. */
export function nodes(children: ReactNode[]) {
  const content = children.filter((x) => x != null && x !== "" && x !== false);
  return content.length ? createElement(Fragment, null, ...content) : null;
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
