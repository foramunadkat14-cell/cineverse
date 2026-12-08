import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters')
    .max(128, 'Password too long'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  avatar: z.string().trim().max(500).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters').max(128),
});

export const movieCreateSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(160),
  slug: z.string().trim().min(1).max(180).optional(),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(3000),
  posterUrl: z.string().trim().min(1, 'Poster URL is required'),
  backdropUrl: z.string().trim().min(1, 'Backdrop URL is required'),
  genres: z
    .union([z.array(z.string().trim().min(1)), z.string().trim().min(1)])
    .transform((val) =>
      Array.isArray(val)
        ? val.map((g) => g.trim()).filter(Boolean)
        : val
            .split(',')
            .map((g) => g.trim())
            .filter(Boolean)
    )
    .refine((arr) => arr.length > 0, 'At least one genre is required'),
  releaseYear: z.coerce.number().int().min(1888).max(2100),
  duration: z.coerce.number().int().min(1),
  rating: z.coerce.number().min(0).max(10).optional().default(7.5),
  cast: z
    .union([z.array(z.string().trim()), z.string().trim()])
    .optional()
    .default([])
    .transform((val) =>
      Array.isArray(val)
        ? val.map((c) => c.trim()).filter(Boolean)
        : val
            .split(',')
            .map((c) => c.trim())
            .filter(Boolean)
    ),
  director: z.string().trim().max(120).optional().default('CineVerse Studio'),
  videoType: z.enum(['mp4', 'hls', 'live']).optional().default('mp4'),
  videoStorageKey: z.string().trim().optional().default(''),
  hlsManifestUrl: z.string().trim().optional().default(''),
  isFeatured: z.coerce.boolean().optional().default(false),
  isPublished: z.coerce.boolean().optional().default(true),
  isSampleDemo: z.coerce.boolean().optional().default(false),
});

export const movieUpdateSchema = movieCreateSchema.partial();

export const historyUpsertSchema = z.object({
  currentTime: z.coerce.number().min(0),
  duration: z.coerce.number().min(1).optional(),
});

export const createRoomSchema = z.object({
  movieId: z.string().trim().min(1, 'Movie ID is required'),
  isPrivate: z.boolean().optional().default(true),
});

export function validateBody(schema) {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => ({
        field: i.path.join('.'),
        message: i.message,
      }));
      return res.status(400).json({
        success: false,
        message: issues[0]?.message || 'Validation failed',
        errors: issues,
      });
    }
    req.body = parsed.data;
    return next();
  };
}
