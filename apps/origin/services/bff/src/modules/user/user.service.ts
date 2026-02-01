/**
 * User module service.
 * Business logic for user profile and preferences.
 */
import type { Prisma } from "../../generated/client";
import { NotFoundError } from "../../core/errors";
import { userRepository } from "./user.repository";

export const userService = {
  /**
   * Get user profile by ID.
   */
  async getProfile(userId: string) {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new NotFoundError("User", userId);
    }
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      avatarUrl: user.avatarUrl,
      timezone: user.timezone,
      createdAt: user.createdAt,
    };
  },

  /**
   * Update user profile.
   */
  async updateProfile(
    userId: string,
    data: {
      firstName?: string;
      lastName?: string;
      avatarUrl?: string;
      timezone?: string;
    }
  ) {
    const user = await userRepository.update(userId, data);
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      avatarUrl: user.avatarUrl,
      timezone: user.timezone,
      updatedAt: user.updatedAt,
    };
  },

  /**
   * Get user preferences.
   */
  async getPreferences(userId: string) {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new NotFoundError("User", userId);
    }
    return user.preferences || {};
  },

  /**
   * Update user preferences.
   */
  async updatePreferences(
    userId: string,
    data: { preferences: Record<string, unknown> }
  ) {
    const user = await userRepository.update(userId, {
      preferences: data.preferences as Prisma.InputJsonValue,
    });
    return user.preferences || {};
  },
};
