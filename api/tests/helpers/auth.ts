import jwt from "jsonwebtoken";

export type TestRole = "SUPER_ADMIN" | "ADMIN" | "USER";

export type JwtTestUser = {
  id: string;
  role: TestRole;
};

export function signJwt(user: JwtTestUser, expiresIn: string = "1h") {
  const secret = process.env.JWT_SECRET || "access-secret";
  return jwt.sign({ id: user.id, role: user.role }, secret, { expiresIn });
}
