'use strict';
// Função serverless da Vercel: todas as rotas /api/* caem aqui (ver vercel.json).
const { createHandler } = require('../lib/app');
module.exports = createHandler();
