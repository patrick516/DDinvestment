import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// Joins class names and drops the ones that lose to a later one
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
