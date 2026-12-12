import request from "supertest";
import { expect } from "chai";
import { randomUUID } from "node:crypto";

const baseUrl = process.env.GOREST_BASE_URL;
const token = process.env.GOREST_TOKEN;

if (!baseUrl || !token) {
  throw new Error("GoREST environment variables are missing");
}

const api = request(baseUrl);

function authorized(method, path) {
  return api[method](path)
    .set("Authorization", `Bearer ${token}`)
    .set("Accept", "application/json");
}

function generateUser() {
  return {
    name: "Test User",
    email: `test-${randomUUID()}@example.com`,
    gender: "male",
    status: "active",
  };
}

describe("GoREST Users API", function () {
  let createdUserId;

  async function createUser(data = generateUser()) {
    const response = await authorized("post", "/users").send(data);

    if (response.status === 201) {
      createdUserId = response.body.id;
    }

    expect(response.status).to.equal(201);
    expect(response.headers["content-type"]).to.match(/json/);
    expect(response.body.id).to.be.a("number");
    expect(response.body).to.deep.include(data);

    return response.body;
  }

  afterEach(async function () {
    if (createdUserId !== undefined) {
      const response = await authorized("delete", `/users/${createdUserId}`);

      expect(response.status).to.be.oneOf([204, 404]);
      createdUserId = undefined;
    }
  });

  it("GET /users - should return a list of users", async function () {
    const response = await api
      .get("/users")
      .expect("Content-Type", /json/)
      .expect(200);

    expect(response.body).to.be.an("array").that.is.not.empty;

    expect(response.body[0]).to.have.all.keys(
      "id",
      "name",
      "email",
      "gender",
      "status",
    );
  });

  it("GET /users/:id - should return a user by ID", async function () {
    const user = await createUser();

    const response = await authorized("get", `/users/${user.id}`)
      .expect("Content-Type", /json/)
      .expect(200);

    expect(response.body).to.deep.equal(user);
  });

  it("POST /users - should create a new user", async function () {
    const data = generateUser();
    const user = await createUser(data);

    expect(user.id).to.be.greaterThan(0);
    expect(user).to.deep.include(data);
  });

  it("PUT /users/:id - should update user data", async function () {
    const user = await createUser();

    const updatedData = {
      ...generateUser(),
      name: "Updated User",
      gender: "female",
      status: "inactive",
    };

    const response = await authorized("put", `/users/${user.id}`)
      .send(updatedData)
      .expect("Content-Type", /json/)
      .expect(200);

    expect(response.body.id).to.equal(user.id);
    expect(response.body).to.deep.include(updatedData);
  });

  it("PATCH /users/:id - should partially update a user", async function () {
    const user = await createUser();

    const response = await authorized("patch", `/users/${user.id}`)
      .send({ status: "inactive" })
      .expect("Content-Type", /json/)
      .expect(200);

    expect(response.body).to.deep.equal({
      ...user,
      status: "inactive",
    });
  });

  it("DELETE /users/:id - should delete a user", async function () {
    const user = await createUser();

    const response = await authorized("delete", `/users/${user.id}`).expect(
      204,
    );

    createdUserId = undefined;

    expect(response.text).to.equal("");
  });

  it("GET /users/:id - should return 404 for a nonexistent user", async function () {
    await authorized("get", "/users/2147483647")
      .expect("Content-Type", /json/)
      .expect(404);
  });

  it("POST /users - should reject unauthorized requests", async function () {
    await api
      .post("/users")
      .send(generateUser())
      .expect("Content-Type", /json/)
      .expect(401);
  });

  it("POST /users - should reject invalid user data", async function () {
    const invalidData = {
      ...generateUser(),
      name: "",
      email: "invalid-email",
    };

    const response = await authorized("post", "/users")
      .send(invalidData)
      .expect("Content-Type", /json/)
      .expect(422);

    expect(response.body).to.be.an("array");

    const fields = response.body.map((error) => error.field);

    expect(fields).to.include.members(["name", "email"]);
  });

  it("POST /users - should reject a duplicate email", async function () {
    const user = await createUser();

    const duplicateData = {
      ...generateUser(),
      email: user.email,
    };

    const response = await authorized("post", "/users")
      .send(duplicateData)
      .expect("Content-Type", /json/)
      .expect(422);

    expect(response.body).to.be.an("array");

    const emailError = response.body.find((error) => error.field === "email");

    expect(emailError).to.exist;
    expect(emailError.message).to.match(/taken/i);
  });

  it("GET /users/:id - should return 404 after deletion", async function () {
    const user = await createUser();

    await authorized("delete", `/users/${user.id}`).expect(204);

    createdUserId = undefined;

    await authorized("get", `/users/${user.id}`)
      .expect("Content-Type", /json/)
      .expect(404);
  });
});
