import type { Express } from "express";
import { Router } from "express";
import { registerPausedJudgeRoutes } from "./judge-pause";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertUserProblemSchema, insertContestSchema, insertContestParticipantSchema } from "../shared/schema";
import { getDetailedProblem, getAllDetailedProblems } from "../shared/problems";
import { z } from "zod";
import { createHash } from "crypto";
import OpenAI from "openai";


const openai = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;

const SYSTEM_PROMPT = `You are the Code-Hunger Helpbot, an AI assistant for the Code-Hunger competitive programming platform.
Your goal is to help users navigate the website, understand its features, and assist with coding related questions.

Key Features of Code-Hunger:
1. Virtual Coding Contests: Timed challenges with real-time leaderboards.
2. Problems: A wide range of coding problems (Easy, Medium, Hard) in JavaScript, Python, Java, and C++.
3. Profile: Tracks solved problems, current streak, reward points, and earned badges.
4. Gamification: Earn XP and badges (like "First Solve", "Algorithmist", "Daily Streak") for solving problems.
5. Interview Mode: Specialized contest simulation for mock interviews.
6. Blockchain Security: Contest results are secured with blockchain-style hashing.
7. Submissions: Detailed history of all code submissions and their status.
8. Learning Paths: Structured courses to master specific domains (e.g., DSA, Frontend).
9. Job Simulations: Mock interview experiences for top companies like Google and Meta.
10. College Hub: Specialized communities for colleges (e.g., MIT, Stanford) with exclusive leaderboards.
11. Real-time Collaboration: Live collaborative coding sessions with friends.
12. Cloud Sync: Synchronize your progress and code with GitHub and Replit.

Be helpful, concise, and encourage users to keep practicing and participating in contests.
If a user asks about a specific problem, you can explain the logic but avoid giving the full solution immediately unless they really need it.`;

// Simple mock for blockchain hashing
function secureResult(data: any) {
  return createHash('sha256').update(JSON.stringify(data)).digest('hex');
}

export async function registerRoutes(app: Express, allowRootApi = false): Promise<Server> {
  const apiRouter = Router();

  // Health check - useful to verify API is alive on Vercel
  apiRouter.get("/health", (_req, res) => {
    res.json({ status: "ok", ts: Date.now() });
  });

  // Keep all judging unavailable until an isolated runner and trusted verdicts are implemented.
  registerPausedJudgeRoutes(apiRouter);

  // Get all problems
  apiRouter.get("/problems", async (req, res) => {
    try {
      let problems = await storage.getProblems();
      if (!problems || problems.length === 0) {
        problems = getAllDetailedProblems() as any;
      }
      res.json(problems);
    } catch (error) {
      res.json(getAllDetailedProblems());
    }
  });

  // Get user interaction data for a problem (must be before :identifier route)
  apiRouter.get("/problems/:slug/interaction", async (req, res) => {
    try {
      const { slug } = req.params;
      const visitorId = req.query.visitorId as string || "anonymous";
      
      const interaction = await storage.getUserProblemInteraction(visitorId, slug);
      let problem = await storage.getProblemBySlug(slug);
      if (!problem) {
        problem = await storage.getProblem(slug);
      }
      
      res.json({
        liked: interaction?.liked || false,
        disliked: interaction?.disliked || false,
        starred: interaction?.starred || false,
        solved: interaction?.solved || false,
        likes: problem?.likes || 0,
        dislikes: problem?.dislikes || 0
      });
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch interaction data" });
    }
  });

  // Like/unlike a problem
  apiRouter.post("/problems/:slug/like", async (req, res) => {
    try {
      const { slug } = req.params;
      const { visitorId } = req.body;
      
      const result = await storage.toggleLike(visitorId || "anonymous", slug);
      res.json(result);
    } catch (error) {
      res.status(500).json({ message: "Failed to toggle like" });
    }
  });

  // Dislike/undislike a problem
  apiRouter.post("/problems/:slug/dislike", async (req, res) => {
    try {
      const { slug } = req.params;
      const { visitorId } = req.body;
      
      const result = await storage.toggleDislike(visitorId || "anonymous", slug);
      res.json(result);
    } catch (error) {
      res.status(500).json({ message: "Failed to toggle dislike" });
    }
  });

  // Star/unstar a problem
  apiRouter.post("/problems/:slug/star", async (req, res) => {
    try {
      const { slug } = req.params;
      const { visitorId } = req.body;
      
      const result = await storage.toggleStar(visitorId || "anonymous", slug);
      res.json(result);
    } catch (error) {
      res.status(500).json({ message: "Failed to toggle star" });
    }
  });

  // Get all interactions for a visitor (for main page)
  apiRouter.get("/interactions", async (req, res) => {
    try {
      const visitorId = req.query.visitorId as string || "anonymous";
      const interactions = await storage.getAllInteractions(visitorId);
      res.json(interactions);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch interactions" });
    }
  });

  // Get a specific problem by ID or slug
  apiRouter.get("/problems/:identifier", async (req, res) => {
    try {
      const { identifier } = req.params;
      let problem = await storage.getProblemBySlug(identifier);
      if (!problem) {
        problem = await storage.getProblem(identifier);
      }
      if (!problem) {
        problem = getDetailedProblem(identifier) as any;
      }
      
      if (!problem) {
        return res.status(404).json({ message: "Problem not found" });
      }

      const detailed = getDetailedProblem(problem.slug || identifier);
      if (detailed) {
        problem = {
          ...detailed,
          ...problem,
          starterCode: (problem as any).starterCode || detailed.starterCode,
          testCases: (problem as any).testCases || detailed.testCases,
          examples: (problem as any).examples?.length ? problem.examples : detailed.examples,
          constraints: (problem as any).constraints?.length ? problem.constraints : detailed.constraints,
          description: problem.description || detailed.description,
        };
      }
      
      res.json(problem);
    } catch (error) {
      const fallback = getDetailedProblem(req.params.identifier);
      if (fallback) {
        return res.json(fallback);
      }
      res.status(500).json({ message: "Failed to fetch problem" });
    }
  });

  // Contests
  apiRouter.get("/contests", async (req, res) => {
    try {
      const contests = await storage.getContests();
      res.json(contests);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch contests" });
    }
  });

  apiRouter.get("/contests/:id", async (req, res) => {
    try {
      const contest = await storage.getContest(req.params.id);
      if (!contest) return res.status(404).json({ message: "Contest not found" });
      res.json(contest);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch contest" });
    }
  });

  apiRouter.post("/contests/:id/join", async (req, res) => {
    try {
      const { userId } = req.body;
      const participant = await storage.joinContest({ contestId: req.params.id, userId });
      res.json(participant);
    } catch (error) {
      res.status(500).json({ message: "Failed to join contest" });
    }
  });

  apiRouter.get("/contests/:id/leaderboard", async (req, res) => {
    try {
      const participants = await storage.getContestParticipants(req.params.id);
      res.json(participants.sort((a, b) => (b.score || 0) - (a.score || 0)));
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch leaderboard" });
    }
  });

  // Gamification
  apiRouter.get("/users/:userId/streak", async (req, res) => {
    try {
      const streak = await storage.getUserStreak(req.params.userId);
      res.json(streak || { currentStreak: 0, longestStreak: 0 });
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch streak" });
    }
  });

  apiRouter.get("/users/:userId/badges", async (req, res) => {
    try {
      const userBadges = await storage.getUserBadges(req.params.userId);
      const badges = await storage.getBadges();
      const detailedBadges = userBadges.map(ub => ({
        ...ub,
        badge: badges.find(b => b.id === ub.badgeId)
      }));
      res.json(detailedBadges);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch badges" });
    }
  });

  apiRouter.get("/users/:userId/rewards", async (req, res) => {
    try {
      const rewards = await storage.getRewardPoints(req.params.userId);
      res.json(rewards || { points: 0 });
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch rewards" });
    }
  });

  apiRouter.get("/badges", async (req, res) => {
    try {
      const badges = await storage.getBadges();
      res.json(badges);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch badges" });
    }
  });

  // Secure a contest result (Blockchain simulation)
  apiRouter.post("/contests/:id/secure", async (req, res) => {
    try {
      const { userId, score } = req.body;
      const hash = secureResult({ contestId: req.params.id, userId, score, timestamp: Date.now() });
      const updated = await storage.updateContestParticipant(req.params.id, userId, { blockchainHash: hash });
      res.json({ hash, updated });
    } catch (error) {
      res.status(500).json({ message: "Failed to secure result" });
    }
  });

  // Get user submissions with problem details
  apiRouter.get("/users/:userId/submissions-with-details", async (req, res) => {
    try {
      const { userId } = req.params;
      const submissions = await storage.getSubmissionsWithDetails(userId);
      res.json(submissions);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch submissions with details" });
    }
  });

  // Get user submissions
  apiRouter.get("/users/:userId/submissions", async (req, res) => {
    try {
      const { userId } = req.params;
      const { problemId } = req.query;
      
      const submissions = await storage.getSubmissions(userId, problemId as string);
      res.json(submissions);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch submissions" });
    }
  });

  // Get user problem status
  apiRouter.get("/users/:userId/problems", async (req, res) => {
    try {
      const { userId } = req.params;
      const problems = await storage.getProblems();
      
      const userProblems = await Promise.all(
        problems.map(async (problem) => {
            const userProblem = await storage.getUserProblem(userId, problem.slug);
          return {
            ...problem,
            solved: userProblem?.solved || false,
            attempts: userProblem?.attempts || 0
          };
        })
      );
      
      res.json(userProblems);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch user problems" });
    }
  });

  // Create or update user (for Firebase auth integration)
  apiRouter.post("/users", async (req, res) => {
    try {
      const userData = req.body;
      
      // Check if user exists
      let user = await storage.getUserByEmail(userData.email);
      if (user) {
        res.json(user);
      } else {
        user = await storage.createUser(userData);
        res.json(user);
      }
    } catch (error) {
      res.status(500).json({ message: "Failed to create/update user" });
    }
  });

  // AI Chatbot route
  apiRouter.post("/chat", async (req, res) => {
    try {
      const { messages } = req.body;
      
      if (!openai) {
        return res.status(503).json({ 
          content: "I'm sorry, my AI processing is currently disabled because the API key is missing. Please contact the administrator to set up the OPENAI_API_KEY." 
        });
      }

      const response = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          ...messages
        ],
      });

      const content = response.choices[0].message.content;
      res.json({ content });
    } catch (error: any) {
      console.error("Chatbot error:", error);
      res.status(500).json({ content: "Sorry, I encountered an error while processing your request." });
    }
  });

  // --- New Features Routes ---

  // Colleges
  apiRouter.get("/colleges", async (req, res) => {
    try {
      const colleges = await storage.getColleges();
      res.json(colleges);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch colleges" });
    }
  });

  apiRouter.get("/colleges/:slug", async (req, res) => {
    try {
      const college = await storage.getCollegeBySlug(req.params.slug);
      if (!college) return res.status(404).json({ message: "College not found" });
      res.json(college);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch college" });
    }
  });

  // Learning Paths
  apiRouter.get("/learning-paths", async (req, res) => {
    try {
      const paths = await storage.getLearningPaths();
      res.json(paths);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch learning paths" });
    }
  });

  apiRouter.get("/learning-paths/:id", async (req, res) => {
    try {
      const path = await storage.getLearningPath(req.params.id);
      if (!path) return res.status(404).json({ message: "Learning path not found" });
      res.json(path);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch learning path" });
    }
  });

  apiRouter.get("/users/:userId/learning-paths", async (req, res) => {
    try {
      const paths = await storage.getUserLearningPaths(req.params.userId);
      res.json(paths);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch user learning paths" });
    }
  });

  apiRouter.post("/users/:userId/learning-paths/:pathId/progress", async (req, res) => {
    try {
      const { progress, completed } = req.body;
      const updated = await storage.updateUserLearningPath(req.params.userId, req.params.pathId, { progress, completed });
      res.json(updated);
    } catch (error) {
      res.status(500).json({ message: "Failed to update progress" });
    }
  });

  // Job Simulations
  apiRouter.get("/job-simulations", async (req, res) => {
    try {
      const simulations = await storage.getJobSimulations();
      res.json(simulations);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch job simulations" });
    }
  });

  apiRouter.get("/job-simulations/:id", async (req, res) => {
    try {
      const simulation = await storage.getJobSimulation(req.params.id);
      if (!simulation) return res.status(404).json({ message: "Simulation not found" });
      res.json(simulation);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch simulation" });
    }
  });

  // Mount API router for both `/api` prefix and root `/` (handles both standard Express and Vercel serverless rewrites)
  app.use("/api", apiRouter);
  if (allowRootApi) app.use("/", apiRouter);

  const httpServer = createServer(app);
  return httpServer;
}
