import mongoose from "mongoose";

const COMPANY_ROLES = [
  "owner",
  "company_admin",
  "location_manager",
  "booking_manager",
  "receptionist",
  "store_manager",
  "sales_manager",
  "staff"
];

const COMPANY_MODULES = [
  "company",
  "booking",
  "store",
  "meetings"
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

  // Meetings
  "meetings.view",
  "meetings.create",
  "meetings.join",
  "meetings.manage",
  "meetings.manage_participants",
  "meetings.view_history",

  // Relatórios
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

    // Unidades às quais o colaborador tem acesso.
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

// Um utilizador só pode ter uma associação por empresa.
companyMembershipSchema.index(
  {
    companyId: 1,
    userId: 1
  },
  {
    unique: true
  }
);

// Pesquisa das empresas às quais um utilizador pertence.
companyMembershipSchema.index({
  userId: 1,
  status: 1
});

// Pesquisa dos colaboradores de uma empresa.
companyMembershipSchema.index({
  companyId: 1,
  status: 1,
  role: 1
});

// Pesquisa de membros com acesso a determinadas unidades.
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
