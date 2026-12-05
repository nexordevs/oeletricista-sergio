import "server-only";
import { prisma } from "@/lib/db";
import { DEFAULT_CATEGORIES } from "@/lib/budget";

export const NOME_CATEGORIA = "Combustível / transporte";

/** Categoria do controle de gastos usada pelo combustível (cria as categorias padrão na primeira vez). */
export async function categoriaCombustivel(userId: string): Promise<string> {
  if ((await prisma.budgetCategory.count({ where: { userId } })) === 0)
    await prisma.budgetCategory.createMany({ data: DEFAULT_CATEGORIES.map(([name, group], i) => ({ userId, name, group, sortOrder: i })) });
  const c = (await prisma.budgetCategory.findFirst({ where: { userId, name: NOME_CATEGORIA } }))
    ?? (await prisma.budgetCategory.findFirst({ where: { userId, name: { contains: "ombust", mode: "insensitive" } } }))
    ?? (await prisma.budgetCategory.create({ data: { userId, name: NOME_CATEGORIA, group: "ESSENCIAL", sortOrder: 4 } }));
  return c.id;
}
