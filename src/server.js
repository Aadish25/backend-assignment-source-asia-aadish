require("dotenv").config();

const app = require("./app");
const { initializeRequestWorker } = require("./queue/requestQueue");

const PORT = Number(process.env.PORT) || 3000;

initializeRequestWorker();

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Server running on port ${PORT}`);
});
