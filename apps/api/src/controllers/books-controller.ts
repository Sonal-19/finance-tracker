import Elysia from "elysia";
import { bookService } from "$/lib/services/book-service";
import { ok } from "$/lib/utils";
import { IdParams } from "$/lib/validations/_common";
import {
  CreateBookSchema,
  UpdateBookSchema,
} from "$/lib/validations/book-validations";
import { protectedUser } from "$/pre-processor";

export const booksController = new Elysia({
  name: "books_controller",
  prefix: "/books",
})
  .use(protectedUser)
  .get("/", async ({ user }) => ok(await bookService.list(user.id)))
  .get(
    "/:id",
    async ({ user, params }) =>
      ok(await bookService.detail(user.id, params.id)),
    {
      params: IdParams,
    },
  )
  .post(
    "/",
    async ({ user, body }) => {
      const book = await bookService.create(user.id, body);
      return ok(book, `${book.name} added`);
    },
    { body: CreateBookSchema },
  )
  .patch(
    "/:id",
    async ({ user, params, body }) =>
      ok(null, await bookService.update(user.id, params.id, body)),
    {
      params: IdParams,
      body: UpdateBookSchema,
    },
  )
  .post(
    "/:id/default",
    async ({ user, params }) => {
      const book = await bookService.makeDefault(user.id, params.id);
      return ok(null, `${book.name} is now your default book`);
    },
    { params: IdParams },
  )
  .delete(
    "/:id",
    async ({ user, params }) => {
      const book = await bookService.remove(user.id, params.id);
      return ok(null, `${book.name} deleted`);
    },
    { params: IdParams },
  );
