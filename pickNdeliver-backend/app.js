require("dotenv").config();
require("./core/database");
let path = require("path");
let cors = require("cors");
var http = require("http");
let logger = require("morgan");
let express = require("express");
let cookieParser = require("cookie-parser");
let serverUtil = require("./core/server");
let appRoutes = require("./routes/index");
let app = express();
const { initSocket } = require("./core/socket");

app.use(cors());
app.use(
  logger(function (tokens, req, res) {
    return [
      tokens.method(req, res),
      tokens.url(req, res),
      tokens.status(req, res),
      tokens.res(req, res, "content-length"),
      "-",
      tokens["response-time"](req, res),
      "ms",
    ].join(" ");
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());

// ✅ Serve static files from "public" folder
app.use(express.static(path.join(__dirname, "public")));

// ✅ Serve uploads as well
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// Health check route
app.get("/check", (req, res) => {
  res.send("server is running!");
});

// ✅ Root route should serve public/index.html
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Mount API routes
appRoutes.forEach((appRoute) => app.use(appRoute.path, appRoute.file));

let port = serverUtil.normalizePort(process.env.PORT || "3000");
app.set("port", port);
let server = http.createServer(app);

// ✅ Initialize sockets
initSocket(server);

//cron 
require('./core/cron.job');

server.listen(port);
server.on("error", (error) => serverUtil.onError(error, port));
server.on("listening", () => serverUtil.onListening(server));

module.exports = app;
