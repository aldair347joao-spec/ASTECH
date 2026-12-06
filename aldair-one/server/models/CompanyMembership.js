
import mongoose from "mongoose";

const COMPANY_ROLES = [
  "owner",
  "company_admin",
  "location_manager",
  "booking_manager",
  "receptionist",
  "store_manager",
  "sales_manager",
  "finance_manager",
  "staff"
];

const COMPANY_MODULES = [
  "company",
  "booking",
  "store",
  "inventory",
  "suppliers",
  "business_sheets",
  "meetings",
  "finance"
];

const COMPANY_PERMISSIONS = [
  // Gestão da empresa
  "company.view",
  "company.update",
  "company.manage_members",
  "company.manage_locations",

  // Booking
  "booking.view",
  "booking.manage_services",
  "booking.manage_professionals",
  "booking.view_reservations",
  "booking.manage_reservations",

  // Store
  "store.view",
  "store.manage_products",
  "store.manage_stock",
  "store.view_orders",
  "store.manage_orders",
  "store.manage_sales",

  // Inventário
  "inventory.view",
  "inventory.manage_products",
  "inventory.manage_movements",
  "inventory.manage_transfers",
  "inventory.manage_adjustments",
  "inventory.view_costs",
  "inventory.manage_stock_alerts",

  // Fornecedores e compras
  "suppliers.view",
  "suppliers.create",
  "suppliers.update",
  "suppliers.manage",
  "suppliers.view_purchase_history",

  // Business Sheets
  "business_sheets.view",
  "business_sheets.create",
  "business_sheets.update",
  "business_sheets.export",
  "business_sheets.view_all_locations",

  // Reuniões empresariais
  "meetings.view",
  "meetings.create",
  "meetings.join",
  "meetings.manage",
  "meetings.manage_participants",
  "meetings.view_history",

  // Gestão financeira
  "finance.view",
  "finance.view_all_locations",
  "finance.create_income",
  "finance.manage_income",
  "finance.create_expenses",
  "finance.manage_expenses",
  "finance.approve_expenses",
  "finance.manage_payments",
  "finance.view_reports",
  "finance.export_reports",

  // Relatórios gerais
  "reports.view",
  "reports.export"
];

const companyMembershipSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    role: {
      type: String,
      enum: COMPANY_ROLES,
      required: true,
      default: "staff"
    },

    permissions: {
      type: [{
        type: String,
        enum: COMPANY_PERMISSIONS
      }],
      default: []
    },

    modules: {
      type: [{
        type: String,
        enum: COMPANY_MODULES
      }],
      default: ["company"]
    },

    // Filiais às quais o colaborador tem acesso.
    locationIds: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "CompanyLocation"
    }],

    status: {
      type: String,
      enum: [
        "invited",
        "active",
        "suspended",
        "removed"
      ],
      default: "invited",
      index: true
    },

    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    joinedAt: {
      type: Date,
      default: null
    },

    // Guardar apenas o hash do token de convite.
    invitationTokenHash: {
      type: String,
      default: null,
      select: false
    },

    invitationExpiresAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Uma associação por utilizador e empresa.
companyMembershipSchema.index(
  {
    companyId: 1,
    userId: 1
  },
  {
    unique: true
  }
);

// Empresas às quais o utilizador pertence.
companyMembershipSchema.index({
  userId: 1,
  status: 1
});

// Colaboradores por empresa, estado e função.
companyMembershipSchema.index({
  companyId: 1,
  status: 1,
  role: 1
});

// Colaboradores com acesso a determinadas filiais.
companyMembershipSchema.index({
  companyId: 1,
  locationIds: 1,
  status: 1
});

const CompanyMembership = mongoose.model(
  "CompanyMembership",
  companyMembershipSchema
);

export {
  COMPANY_ROLES,
  COMPANY_MODULES,
  COMPANY_PERMISSIONS
};

export default CompanyMembership;
