import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { categories, projects, tags } from "@/db/schema";
import type { CategoryDTO, ProjectDTO, TagDTO } from "@/lib/types";
import type { z } from "zod";
import type {
  categorySchema,
  categoryUpdateSchema,
  projectSchema,
  projectUpdateSchema,
  tagSchema,
  tagUpdateSchema,
} from "@/lib/validation";
import { HttpError, notFound } from "../http";

/* ---------- Categories ---------- */

const catDTO = (c: typeof categories.$inferSelect): CategoryDTO => ({ id: c.id, name: c.name, color: c.color, position: c.position });

export async function listCategories(userId: string) {
  const rows = await db.select().from(categories).where(eq(categories.userId, userId)).orderBy(asc(categories.position), asc(categories.name));
  return rows.map(catDTO);
}

export async function createCategory(userId: string, input: z.infer<typeof categorySchema>) {
  const [{ max }] = await db
    .select({ max: sql<number | null>`max(${categories.position})` })
    .from(categories)
    .where(eq(categories.userId, userId));
  const [row] = await db.insert(categories).values({ userId, ...input, position: (max ?? 0) + 1024 }).returning();
  return catDTO(row);
}

export async function updateCategory(userId: string, id: string, input: z.infer<typeof categoryUpdateSchema>) {
  const [row] = await db.update(categories).set(input).where(and(eq(categories.id, id), eq(categories.userId, userId))).returning();
  if (!row) throw notFound("Categoria");
  return catDTO(row);
}

export async function deleteCategory(userId: string, id: string) {
  const [row] = await db.delete(categories).where(and(eq(categories.id, id), eq(categories.userId, userId))).returning();
  if (!row) throw notFound("Categoria");
}

/** Default categories created on first access, so the app is useful right away. */
export const DEFAULT_CATEGORIES = [
  { name: "Trabalho", color: "#8B7CFF" },
  { name: "Estudos", color: "#45D6B5" },
  { name: "Pessoal", color: "#F5A524" },
  { name: "Casa", color: "#5EA2F7" },
  { name: "Financeiro", color: "#F06292" },
];

/* ---------- Tags ---------- */

const tagDTO = (t: typeof tags.$inferSelect): TagDTO => ({ id: t.id, name: t.name, color: t.color });

export async function listTags(userId: string) {
  const rows = await db.select().from(tags).where(eq(tags.userId, userId)).orderBy(asc(tags.name));
  return rows.map(tagDTO);
}

export async function createTag(userId: string, input: z.infer<typeof tagSchema>) {
  const [row] = await db.insert(tags).values({ userId, ...input }).returning();
  return tagDTO(row);
}

export async function updateTag(userId: string, id: string, input: z.infer<typeof tagUpdateSchema>) {
  const [row] = await db.update(tags).set(input).where(and(eq(tags.id, id), eq(tags.userId, userId))).returning();
  if (!row) throw notFound("Tag");
  return tagDTO(row);
}

export async function deleteTag(userId: string, id: string) {
  const [row] = await db.delete(tags).where(and(eq(tags.id, id), eq(tags.userId, userId))).returning();
  if (!row) throw notFound("Tag");
}

/* ---------- Projects ---------- */

const projDTO = (p: typeof projects.$inferSelect): ProjectDTO => ({
  id: p.id,
  name: p.name,
  description: p.description,
  color: p.color,
  startDate: p.startDate,
  dueDate: p.dueDate,
  status: p.status,
  createdAt: p.createdAt.toISOString(),
});

export async function listProjects(userId: string) {
  const rows = await db.select().from(projects).where(eq(projects.userId, userId)).orderBy(asc(projects.createdAt));
  return rows.map(projDTO);
}

export async function createProject(userId: string, input: z.infer<typeof projectSchema>) {
  const [row] = await db
    .insert(projects)
    .values({ userId, ...input, description: input.description ?? null, startDate: input.startDate ?? null, dueDate: input.dueDate ?? null })
    .returning();
  return projDTO(row);
}

export async function updateProject(userId: string, id: string, input: z.infer<typeof projectUpdateSchema>) {
  const [current] = await db.select().from(projects).where(and(eq(projects.id, id), eq(projects.userId, userId)));
  if (!current) throw notFound("Projeto");
  const start = input.startDate !== undefined ? input.startDate : current.startDate;
  const due = input.dueDate !== undefined ? input.dueDate : current.dueDate;
  if (start && due && start > due) {
    throw new HttpError(422, "Dados inválidos", { dueDate: "O prazo deve ser depois do início" });
  }
  const [row] = await db.update(projects).set(input).where(eq(projects.id, id)).returning();
  return projDTO(row);
}

export async function deleteProject(userId: string, id: string) {
  const [row] = await db.delete(projects).where(and(eq(projects.id, id), eq(projects.userId, userId))).returning();
  if (!row) throw notFound("Projeto");
}
