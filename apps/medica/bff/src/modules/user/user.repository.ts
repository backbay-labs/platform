/**
 * User module repository.
 * Data access layer for user operations.
 */
import type { Prisma, User } from "../../generated/client";
import { db } from "../../core/db";

export const userRepository = {
  /**
   * Find user by ID.
   */
  async findById(id: string): Promise<User | null> {
    return db.user.findUnique({ where: { id } });
  },

  /**
   * Find user by email.
   */
  async findByEmail(email: string): Promise<User | null> {
    return db.user.findUnique({ where: { email } });
  },

  /**
   * Create a new user.
   */
  async create(data: Prisma.UserCreateInput): Promise<User> {
    return db.user.create({ data });
  },

  /**
   * Update user by ID.
   */
  async update(id: string, data: Prisma.UserUpdateInput): Promise<User> {
    return db.user.update({ where: { id }, data });
  },

  /**
   * Upsert user (create if not exists, update if exists).
   */
  async upsert(
    id: string,
    email: string | null,
    data: Partial<Prisma.UserCreateInput>
  ): Promise<User> {
    return db.user.upsert({
      where: { id },
      create: { id, email, ...data },
      update: data,
    });
  },
};
