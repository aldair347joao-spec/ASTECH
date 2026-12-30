
import mongoose from "mongoose";

import User from "../models/User.js";
import CenterPayment from "../models/CenterPayment.js";

export async function connectDatabase() {
  const mongoUri = process.env.MONGODB_URI;

  if (!mongoUri) {
    throw new Error(
      "MONGODB_URI não está configurada no Web Service."
    );
  }

  try {
    await mongoose.connect(mongoUri, {
      dbName: process.env.DB_NAME || "aldair_one"
    });

    console.log(
      "MongoDB conectado à base aldair_one."
    );

    // =================================================
    // VERIFICAR ÍNDICES DO UTILIZADOR
    // =================================================

    await User.createIndexes();

    console.log(
      "Índices do modelo User verificados."
    );

    // =================================================
    // VERIFICAR ÍNDICES DOS PAGAMENTOS DOS CENTROS
    // =================================================

    await CenterPayment.createIndexes();

    console.log(
      "Índices de CenterPayment verificados."
    );

    console.log(
      "Índice único de pagamentos pendentes verificado."
    );

  } catch (error) {
    console.error(
      "Erro ao conectar ou preparar a base de dados:",
      error.message
    );

    await mongoose.disconnect().catch(() => {});

    throw error;
  }
}
