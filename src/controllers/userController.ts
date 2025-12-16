import { Get, Route, Tags, Controller, Security, Request } from "tsoa";
import * as express from "express";

// 1. Define the Interface (This becomes your Schema automatically!)
interface User {
  id: number;
  name: string;
  email: string;
}

@Route("users")
@Tags("User")
export class UserController extends Controller {
  @Get("me")
  @Security("jwt")
  public async getMyProfile(
    @Request() request: express.Request
  ): Promise<{ id: number; message: string }> {
    const user = (request as any).user;
    return { id: user.id, message: "This is private data!" };
  }

  @Get("{userId}")
  public async getUser(userId: number): Promise<User> {
    return {
      id: userId,
      name: "John Doe",
      email: "john@example.com",
    };
  }
}
