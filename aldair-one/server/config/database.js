
import mongoose from "mongoose";

// Utilizadores.
import User from "../models/User.js";

// Multi-Centro.
import TrainingCenter from "../models/TrainingCenter.js";
import CenterPayment from "../models/CenterPayment.js";

// Tele Saúde.
import HealthProfessionalApplication from "../models/HealthProfessionalApplication.js";
import HealthProfessional from "../models/HealthProfessional.js";
import HealthSpecialty from "../models/HealthSpecialty.js";
import HealthAppointment from "../models/HealthAppointment.js";
import HealthPayment from "../models/HealthPayment.js";

// Empresa e estrutura organizacional.
import Company from "../models/Company.js";
import CompanyLocation from "../models/CompanyLocation.js";
import CompanyMembership from "../models/CompanyMembership.js";
import CompanyAuditLog from "../models/CompanyAuditLog.js";

// Fornecedores e compras.
import Supplier from "../models/Supplier.js";
import Purchase from "../models/Purchase.js";
import SupplierPayment from "../models/SupplierPayment.js";
import PurchaseReceipt from "../models/PurchaseReceipt.js";

// Inventário.
import InventoryProduct from "../models/InventoryProduct.js";
import InventoryBalance from "../models/InventoryBalance.js";
import InventoryMovement from "../models/InventoryMovement.js";
import InventoryTransfer from "../models/InventoryTransfer.js";
import InventoryCount from "../models/InventoryCount.js";
import InventoryAlert from "../models/InventoryAlert.js";

// Gestão financeira.
import BusinessExpense from "../models/BusinessExpense.js";
import BusinessIncome from "../models/BusinessIncome.js";

// Reuniões empresariais.
import CompanyMeeting from "../models/CompanyMeeting.js";

// Relatórios empresariais.
import BusinessSheet from "../models/BusinessSheet.js";

const DATABASE_MODELS = [
  User,

  // Multi-Centro.
  TrainingCenter,
  CenterPayment,

  // Tele Saúde.
  HealthProfessionalApplication,
  HealthProfessional,
  HealthSpecialty,
  HealthAppointment,
  HealthPayment,

  // Empresa.
  Company,
  CompanyLocation,
  CompanyMembership,
  CompanyAuditLog,

  // Fornecedores e compras.
  Supplier,
  Purchase,
  SupplierPayment,
  PurchaseReceipt,

  // Inventário.
  InventoryProduct,
  InventoryBalance,
  InventoryMovement,
  InventoryTransfer,
  InventoryCount,
  InventoryAlert,

  // Finanças.
  BusinessExpense,
  BusinessIncome,

  // Reuniões e relatórios.
  CompanyMeeting,
  BusinessSheet
];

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

    // Verificar e criar os índices dos modelos registados.
    for (const model of DATABASE_MODELS) {
      await model.createIndexes();

      console.log(
        `Índices verificados: ${model.modelName}`
      );
    }

    console.log(
      `${DATABASE_MODELS.length} modelos registados e índices verificados.`
    );

    console.log(
      "Multi-Centro, Tele Saúde e módulos empresariais preparados."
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
