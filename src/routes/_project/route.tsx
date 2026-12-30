import { createFileRoute } from "@tanstack/react-router";

// The pathless parent uses TanStack Router's built-in outlet. Loading a separate
// lazy module for an empty wrapper made every project depend on a single chunk.
export const Route = createFileRoute("/_project")({});
