
import { Router } from "express";
import mongoose from "mongoose";
import { randomBytes } from "node:crypto";

import Company from "../models/Company.js";
import CompanyLocation from "../models/CompanyLocation.js";
import CompanyMembership from "../models/CompanyMembership.js";

import { authenticate } from "../middleware/auth.js";

const router = Router();

function createSlug(name) {
  const base = String(name)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 55);

  return `${base || "empresa"}-${randomBytes(4).toString("hex")}`;
}

function cleanString(value, maxLength = 300) {
  return typeof value === "string"
    ? value.trim().slice(0, maxLength)
    : "";
}

/**
 * POST /api/companies
 *
 * Cria uma empresa e a respetiva filial principal.
 * Ambas são gravadas na mesma transação.
 */
router.post("/", authenticate, async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const name = cleanString(req.body.name, 120);
    const industry = cleanString(req.body.industry, 100);
    const email = cleanString(req.body.email, 150).toLowerCase();
    const phone = cleanString(req.body.phone, 30);

    const locationName = cleanString(
      req.body.location?.name || "Sede",
      120
    );

    const address = cleanString(
      req.body.location?.address,
      300
    );

    const city = cleanString(
      req.body.location?.city,
      100
    );

    const province = cleanString(
      req.body.location?.province,
      100
    );

    const locationPhone = cleanString(
      req.body.location?.phone || phone,
      30
    );

    const locationEmail = cleanString(
      req.body.location?.email || email,
      150
    ).toLowerCase();

    if (!name || !industry || !email || !phone) {
      return res.status(400).json({
        success: false,
        message: "Preenche o nome, atividade, email e telefone da empresa."
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Indica um endereço de email válido."
      });
    }

    if (!address || !city) {
      return res.status(400).json({
        success: false,
        message: "Indica a morada e a cidade da filial principal."
      });
    }

    if (!req.user?._id) {
      return res.status(401).json({
        success: false,
        message: "Sessão inválida."
      });
    }

    const userId = req.user._id;
    let createdCompany;
    let createdLocation;

    await session.withTransaction(async () => {
      const companyData = {
        ownerId: userId,
        name,
        legalName: cleanString(req.body.legalName, 160),
        slug: createSlug(name),
        industry,
        description: cleanString(req.body.description, 1500),
        email,
        phone,
        taxNumber: cleanString(req.body.taxNumber, 50),
        website: cleanString(req.body.website, 200),
        country: "AO",
        currency: "AOA",
        timezone: "Africa/Luanda",
        createdBy: userId
      };

      const companies = await Company.create(
        [companyData],
        { session }
      );

      createdCompany = companies[0];

      const locations = await CompanyLocation.create(
        [{
          companyId: createdCompany._id,
          name: locationName,
          code: "MAIN",
          phone: locationPhone,
          email: locationEmail,
          address,
          city,
          province,
          country: "AO",
          isMain: true,
          isActive: true
        }],
        { session }
      );

      createdLocation = locations[0];
    });

    return res.status(201).json({
      success: true,
      message: "Empresa e filial principal criadas com sucesso.",
      company: {
        id: String(createdCompany._id),
        name: createdCompany.name,
        slug: createdCompany.slug,
        industry: createdCompany.industry,
        email: createdCompany.email,
        phone: createdCompany.phone,
        isOwner: true
      },
      location: {
        id: String(createdLocation._id),
        name: createdLocation.name,
        code: createdLocation.code,
        address: createdLocation.address,
        city: createdLocation.city,
        province: createdLocation.province,
        isMain: createdLocation.isMain
      }
    });
  } catch (error) {
    console.error("Erro ao criar empresa:", error.message);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Já existe um registo com um dos identificadores utilizados."
      });
    }

    return res.status(500).json({
      success: false,
      message: "Não foi possível criar a empresa. Tenta novamente."
    });
  } finally {
    await session.endSession();
  }
});

/**
 * GET /api/companies
 *
 * Devolve as empresas às quais o utilizador autenticado
 * tem acesso, juntamente com as filiais autorizadas.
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
          modules: [
            "company",
            "booking",
            "store",
            "inventory",
            "suppliers",
            "business_sheets",
            "meetings",
            "finance"
          ],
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
