
const http = require("http");
const { URL } = require("url");
const data = require("./data"); 

const PORT = 3000;


function normalizePath(pathname) {
  if (pathname.length > 1 && pathname.endsWith("/")) return pathname.slice(0, -1);
  return pathname;
}

function sendJson(res, status, payload) {
  const body = payload === undefined ? "" : JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(body);
}

function notFound(res) {
  return sendJson(res, 404, { message: "Not Found" });
}

function badRequest(res, msg) {
  return sendJson(res, 400, { message: msg || "Bad Request" });
}

function methodNotAllowed(res) {
  return sendJson(res, 405, { message: "Method Not Allowed" });
}

function parseId(str) {
  const n = Number(str);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

function nextId(arr) {
  return arr.length ? Math.max(...arr.map((x) => x.id)) + 1 : 1;
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
  });
}

function safeUser(u) {
  const { password, ...rest } = u;
  return rest;
}


const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    return res.end();
  }



  const urlObj = new URL(req.url, `http://${req.headers.host}`);
  const pathname = normalizePath(urlObj.pathname); 
  const parts = pathname.split("/").filter(Boolean); 

  // Must be /api/...
  if (parts[0] !== "api") return notFound(res);

  const resource = parts[1]; 
  const id = parts.length >= 3 ? parseId(parts[2]) : null;

  try {
   
    if (resource === "products") {
    
    if (req.method === "GET" && parts.length === 2) {
        return sendJson(res, 200, data.products);
      }
      if (req.method === "GET" && parts.length === 3) {
        if (!id) return badRequest(res, "Invalid product id");
        const item = data.products.find((p) => p.id === id);
        if (!item) return sendJson(res, 404, { message: "Product not found" });
        return sendJson(res, 200, item);
      }


      if (req.method === "PUT" && parts.length === 3) {
        if (!id) return badRequest(res, "Invalid product id");
        const idx = data.products.findIndex((p) => p.id === id);
        if (idx === -1) return sendJson(res, 404, { message: "Product not found" });

        const body = await parseBody(req);
        const { name, price, categoryId } = body;

        if (typeof name !== "string" || typeof price !== "number" || typeof categoryId !== "number") {
          return badRequest(res, "PUT requires { name: string, price: number, categoryId: number }");
        }

        const replaced = { id, name, price, categoryId };
        data.products[idx] = replaced;
        return sendJson(res, 200, replaced);
      }


      if (req.method === "PATCH" && parts.length === 3) {
        if (!id) return badRequest(res, "Invalid product id");
        const item = data.products.find((p) => p.id === id);
        if (!item) return sendJson(res, 404, { message: "Product not found" });

        const body = await parseBody(req);
        const allowed = ["name", "price", "categoryId"];
        const keys = Object.keys(body);

        if (keys.length === 0) return badRequest(res, "PATCH body cannot be empty");
        if (keys.some((k) => !allowed.includes(k))) {
          return badRequest(res, `Only allowed fields: ${allowed.join(", ")}`);
        }

        if ("name" in body && typeof body.name !== "string") return badRequest(res, "name must be string");
        if ("price" in body && typeof body.price !== "number") return badRequest(res, "price must be number");
        if ("categoryId" in body && typeof body.categoryId !== "number") return badRequest(res, "categoryId must be number");

        Object.assign(item, body);
        return sendJson(res, 200, item);
      }

      if (req.method === "DELETE" && parts.length === 3) {
        if (!id) return badRequest(res, "Invalid product id");
        const idx = data.products.findIndex((p) => p.id === id);
        if (idx === -1) return sendJson(res, 404, { message: "Product not found" });
        data.products.splice(idx, 1);
        return sendJson(res, 204);
      }

      return methodNotAllowed(res);
    }


    if (resource === "categories") {
      if (req.method === "GET" && parts.length === 2) {
        return sendJson(res, 200, data.categories);
      }

      if (req.method === "POST" && parts.length === 2) {
        const body = await parseBody(req);
        const { name } = body;

        if (typeof name !== "string" || !name.trim()) {
          return badRequest(res, "POST requires { name: string }");
        }

        const newCat = { id: nextId(data.categories), name: name.trim() };
        data.categories.push(newCat);
        return sendJson(res, 201, newCat);
      }

      return methodNotAllowed(res);
    }


    if (resource === "users") {
      if (req.method === "GET" && parts.length === 2) {
        return sendJson(res, 200, data.users.map(safeUser));
      }

      if (req.method === "GET" && parts.length === 3) {
        if (!id) return badRequest(res, "Invalid user id");
        const u = data.users.find((x) => x.id === id);
        if (!u) return sendJson(res, 404, { message: "User not found" });
        return sendJson(res, 200, safeUser(u));
      }

      if (req.method === "POST" && parts.length === 2) {
        const body = await parseBody(req);
        const { name, email, password } = body;

        if (typeof name !== "string" || typeof email !== "string" || typeof password !== "string") {
          return badRequest(res, "POST requires { name: string, email: string, password: string }");
        }

        const exists = data.users.some((u) => u.email.toLowerCase() === email.toLowerCase());
        if (exists) return sendJson(res, 409, { message: "Email already exists" });

        const newUser = { id: nextId(data.users), name, email, password };
        data.users.push(newUser);
        return sendJson(res, 201, safeUser(newUser));
      }


      if (req.method === "PATCH" && parts.length === 3) {
        if (!id) return badRequest(res, "Invalid user id");
        const u = data.users.find((x) => x.id === id);
        if (!u) return sendJson(res, 404, { message: "User not found" });

        const body = await parseBody(req);
        if (!("password" in body) || typeof body.password !== "string") {
          return badRequest(res, "PATCH requires { password: string }");
        }

        u.password = body.password;
        return sendJson(res, 200, safeUser(u));
      }


      if (req.method === "DELETE" && parts.length === 3) {
        if (!id) return badRequest(res, "Invalid user id");
        const idx = data.users.findIndex((x) => x.id === id);
        if (idx === -1) return sendJson(res, 404, { message: "User not found" });
        data.users.splice(idx, 1);
        return sendJson(res, 204);
      }

      return methodNotAllowed(res);
    }

    return notFound(res);
  } catch (err) {
    if (err.message === "Invalid JSON") return badRequest(res, "Invalid JSON in request body");
    console.error(err);
    return sendJson(res, 500, { message: "Server Error" });
  }
});

server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log("Try: GET http://localhost:3000/api/products");
});