const { handleApi } = require("../lib/handler");

module.exports = async function handler(req, res) {
  return handleApi(req, res);
};
