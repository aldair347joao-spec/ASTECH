
import { Router } from "express";
import mongoose from "mongoose";

import Company from "../models/Company.js";
import CompanyLocation from "../models/CompanyLocation.js";
import CompanyMembership from "../models/CompanyMembership.js";

import { authenticate } from "../middleware/auth.js";

const router = Router();

/**
 * GET /api/companies
 *
 * Devolve as empresas às quais o utilizador autenticado
 * tem acesso, juntamente com as filiais autorizadas.
 *
 * O proprietário recebe todas as filiais ativas.
 * O colaborador recebe apenas as filiais atribuídas.
 */
router.get("/", authenticate, async (req, res) => {
  try {
    const userId = req.user._id;

    const [ownedCompanies, memberships] = await Promise.all([
      Company.find({
        ownerId: userId,
        status: "active"
      })
        .select(
          "name legalName slug industry email phone country currency timezone enabledModules status"
        )
        .lean(),

      CompanyMembership.find({
        userId,
        status: "active"
      })
        .select(
          "companyId role permissions modules locationIds status"
        )
        .lean()
    ]);

    const membershipCompanyIds = memberships.map(
      membership => membership.companyId
    );

    const memberCompanies = membershipCompanyIds.length
      ? await Company.find({
          _id: { $in: membershipCompanyIds },
          status: "active"
        })
          .select(
            "name legalName slug industry email phone country currency timezone enabledModules status"
          )
          .lean()
      : [];

    const companyMap = new Map();

    for (const company of ownedCompanies) {
      companyMap.set(String(company._id), {
        ...company,
        isOwner: true,
        membership: {
          role: "owner",
          permissions: [],
          modules: ["company", "booking", "store", "inventory", "suppliers", "business_sheets", "meetings", "finance"],
          locationIds: []
        }
      });
    }

    for (const company of memberCompanies) {
      const membership = memberships.find(
        item => String(item.companyId) === String(company._id)
      );

      if (!membership) continue;

      companyMap.set(String(company._id), {
        ...company,
        isOwner: false,
        membership: {
          role: membership.role,
          permissions: membership.permissions || [],
          modules: membership.modules || [],
          locationIds: (membership.locationIds || []).map(String)
        }
      });
    }

    const companies = Array.from(companyMap.values());

    if (companies.length === 0) {
      return res.json({
        success: true,
        companies: []
      });
    }

    const ownerCompanyIds = companies
      .filter(company => company.isOwner)
      .map(company => company._id);

    const collaboratorLocationIds = companies
      .filter(company => !company.isOwner)
      .flatMap(company => company.membership.locationIds);

    const locationConditions = [];

    if (ownerCompanyIds.length > 0) {
      locationConditions.push({
        companyId: { $in: ownerCompanyIds },
        isActive: true
      });
    }

    if (collaboratorLocationIds.length > 0) {
      const validLocationIds = collaboratorLocationIds
        .filter(id => mongoose.isValidObjectId(id));

      if (validLocationIds.length > 0) {
        locationConditions.push({
          _id: {
            $in: validLocationIds.map(
              id => new mongoose.Types.ObjectId(id)
            )
          },
          isActive: true
        });
      }
    }

    const locations = locationConditions.length > 0
      ? await CompanyLocation.find({
          $or: locationConditions
        })
          .select(
            "companyId name code description phone email address city province country coordinates openingHours isMain isActive"
          )
          .sort({
            isMain: -1,
            name: 1
          })
          .lean()
      : [];

    const locationsByCompany = new Map();

    for (const location of locations) {
      const companyId = String(location.companyId);

      if (!locationsByCompany.has(companyId)) {
        locationsByCompany.set(companyId, []);
      }

      locationsByCompany.get(companyId).push(location);
    }

    const result = companies.map(company => ({
      id: String(company._id),
      name: company.name,
      legalName: company.legalName,
      slug: company.slug,
      industry: company.industry,
      email: company.email,
      phone: company.phone,
      country: company.country,
      currency: company.currency,
      timezone: company.timezone,
      enabledModules: company.enabledModules || {},
      isOwner: company.isOwner,
      membership: company.membership,
      locations: locationsByCompany.get(String(company._id)) || []
    }));

    return res.json({
      success: true,
      companies: result
    });
  } catch (error) {
    console.error(
      "Erro ao carregar empresas do utilizador:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Não foi possível carregar as empresas."
    });
  }
});

export default router;
