import type { Express } from "express";

export async function buildApp(): Promise<Express> {
  const { createApp } = await import("../../src/app");
  return createApp();
}
