import express from "express";
import { z } from "zod";

const app = express();
app.use(express.json());

const NameSchema = z.object({
  title: z.string().optional(),
  first: z.string().min(1, "first is required"),
  last: z.string().min(1, "last is required"),
});

const LocationSchema = z.object({
  country: z.string().min(1, "country is required"),
});

const UserSchema = z.object({
  name: NameSchema,
  location: LocationSchema,
});

// Accept a single user or an array of users
const UsersInputSchema = z.union([UserSchema, z.array(UserSchema).nonempty()]);

// Schema for randomuser
const RandomUserApiSchema = z.object({
  results: z
    .array(
      z.object({
        name: NameSchema,
        location: LocationSchema,
      })
    )
    .nonempty(),
});

// Phase 1: ping
app.get("/ping", (_req, res) => {
  res.json({ message: "pong" });
});

// Phase 2: /random-person
app.get("/random-person", async (_req, res) => {
  try {
    const response = await fetch(
      "https://randomuser.me/api/?inc=name,location&noinfo"
    );

    if (!response.ok) {
      return res.status(502).json({ error: "Upstream API error" });
    }

    const data = await response.json();
    const parsedApi = RandomUserApiSchema.safeParse(data);

    if (!parsedApi.success) {
      return res.status(502).json({
        error: "Upstream API returned unexpected shape",
        issues: parsedApi.error.flatten(),
      });
    }

    const person = parsedApi.data.results[0];
    if (!person) {
      return res.status(502).json({ error: "No person found in API response" });
    }
    const fullName = `${person.name.first} ${person.name.last}`.trim();

    return res.json({
      fullName,
      country: person.location.country,
    });
  } catch (err) {
    console.error(err);
    return res
      .status(500)
      .json({ error: "Something went wrong fetching a random person" });
  }
});

// Phase 3: /users POST
app.post("/users", (req, res) => {
  const parsed = UsersInputSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: "Validation failed",
      issues: parsed.error.flatten(),
    });
  }

  return res.status(201).json({
    message: "User(s) accepted",
    data: parsed.data,
  });
});

// Phase 4: /random-login
const RandomLoginSchema = z.object({
  results: z
    .array(
      z.object({
        login: z.object({
          username: z.string(),
        }),
        registered: z.object({
          // validate it's a parsable date string
          date: z.string().refine((s) => !Number.isNaN(Date.parse(s)), {
            message: "registered.date must be an ISO date string",
          }),
        }),
      })
    )
    .nonempty(),
});

type RandomLogin = z.infer<typeof RandomLoginSchema>;

/**
 * GET /random-login
 * - fetches a random user
 * - validates the response
 * - returns username and registered date (YYYY-MM-DD)
 * - also includes a short summary
 */
app.get("/random-login", async (_req, res) => {
  try {
    const response = await fetch(
      "https://randomuser.me/api/?inc=login,registered&noinfo"
    );
    if (!response.ok) {
      return res.status(502).json({ error: "Upstream API error" });
    }

    const data = await response.json();
    const parsed = RandomLoginSchema.safeParse(data);

    if (!parsed.success) {
      return res.status(500).json({
        error: "Unexpected API shape",
        issues: parsed.error.flatten(),
      });
    }

    const user = parsed.data.results[0];
    if (!user) {
      return res.status(502).json({ error: "No user found in API response" });
    }
    const { login, registered } = user;
    const isoDate = new Date(registered.date).toISOString().slice(0, 10); // YYYY-MM-DD

    return res.json({
      username: login.username,
      registeredDate: isoDate,
      summary: `${login.username} (registered on ${isoDate})`,
    });
  } catch (err) {
    console.error(err);
    return res
      .status(500)
      .json({ error: "Something went wrong fetching a random login" });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
