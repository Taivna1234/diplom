import { Request, Response } from "express";
import { BooksService } from "./books.service";
import { TranslationService } from "../translation/translation.service";
import { ActivityService } from "../activity/activity.service";
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
const translationService = new TranslationService();

export class BooksController {
  static async createManual(req: Request, res: Response) {
    try {
      const book = await BooksService.createManualBook(req.body);
      res.status(201).json(book);
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: "Failed to create book" });
    }
  }

  static async search(req: Request, res: Response) {
    try {
      const { q } = req.query;

      if (!q) {
        return res.status(400).json({ message: "Query required" });
      }

      const books = await BooksService.searchBooks(q as string);

      res.json(books);

    } catch (error) {
      console.error(error);
      res.status(500).json({ message: "Failed to search books" });
    }
  }

  static async getById(req: Request, res: Response) {
    try {

      const { id } = req.params;
      const { lang } = req.query;

      const book = await BooksService.getBookById(id as string);

      // Record the view for "trending" (activity needs the internal book id, not the Google id)
      if (req.user) {
        const rec = await prisma.book.findUnique({ where: { externalId: id as string }, select: { id: true } });
        if (rec) await ActivityService.track(req.user.userId, rec.id, "SEARCH");
      }

      if (lang === "mn") {

        if (book.title) {
          book.title = await translationService.translate(book.title, "mn", { allowAI: true });
        }

        if (book.description) {
          book.description = await translationService.translate(book.description, "mn", { allowAI: true });
        }

      }

      res.json(book);

    } catch (error) {
      console.error(error);
      res.status(500).json({ message: "Failed to fetch book" });
    }
  }
}
