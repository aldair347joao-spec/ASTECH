
import { Router } from "express";
import mongoose from "mongoose";

import CompanyLocation from "../models/CompanyLocation.js";

import { authenticate } from "../middleware/auth.js";

import {
  requireCompanyAccess,
  requireModule,
  requirePermission
} from "../middleware/companyAccess.js";

import {
  writeAuditLogFromRequest
} from "../services/auditService.js";

const router = Router();

router.use(authenticate);

function cleanString(value, maxLength = 300) {
  return typeof value === "string"
    ? value.trim().slice(0, maxLength)
    : "";
}

function canAccessLocation(req, location) {
  if (req.companyAccess.isOwner) {
    return true;
  }

  const assigned =
    req.companyMembership?.locationIds || [];

  return assigned.some(
    id => String(id) === String(location._id)
  );
}

function sendError(res, status, message) {
  return res.status(status).json({
    success: false,
    message
  });
}

// Criar filial adicional
router.post(
  "/:companyId/locations",
  requireCompanyAccess(),
  requireModule("company"),
  requirePermission("company.manage_locations"),
  async (req, res) => {
    let session;

    try {
      const name = cleanString(req.body.name, 120);
      const code = cleanString(req.body.code, 24).toUpperCase();
      const address = cleanString(req.body.address, 300);
      const city = cleanString(req.body.city, 100);

      if (!name || !code || !address || !city) {
        return sendError(
          res,
          400,
          "Preenche o nome, código, morada e cidade da filial."
        );
      }

      if (!/^[A-Z0-9_-]+$/.test(code)) {
        return sendError(
          res,
          400,
          "O código só pode conter letras, números, hífen e underscore."
        );
      }

      session = await mongoose.startSession();

      let createdLocation;

      await session.withTransaction(async () => {
        const locations = await CompanyLocation.create(
          [{
            companyId: req.company._id,
            name,
            code,
            description: cleanString(req.body.description, 1000),
            phone: cleanString(req.body.phone, 30),
            email: cleanString(req.body.email, 150).toLowerCase(),
            address,
            city,
            province: cleanString(req.body.province, 100),
            country: cleanString(req.body.country, 2).toUpperCase() || "AO",
            coordinates: {
              latitude: req.body.coordinates?.latitude,
              longitude: req.body.coordinates?.longitude
            },
            openingHours: Array.isArray(req.body.openingHours)
              ? req.body.openingHours
              : [],
            isMain: false,
            isActive: true
          }],
          { session }
        );

        createdLocation = locations[0];

        await writeAuditLogFromRequest(req, {
          module: "company",
          action: "created",
          entityType: "CompanyLocation",
          entityId: createdLocation._id,
          locationId: createdLocation._id,
          description: `Criou a filial ${createdLocation.name}.`,
          metadata: {
            code: createdLocation.code,
            city: createdLocation.city
          },
          session
        });
      });

      return res.status(201).json({
        success: true,
        message: "Filial criada com sucesso.",
        location: createdLocation
      });
    } catch (error) {
      console.error("Erro ao criar filial:", error.message);

      if (error.code === 11000) {
        return sendError(
          res,
          409,
          "Já existe uma filial com este código."
        );
      }

      if (error.name === "ValidationError") {
        return sendError(
          res,
          400,
          "Os dados da filial são inválidos."
        );
      }

      return sendError(
        res,
        500,
        "Não foi possível criar a filial."
      );
    } finally {
      if (session) {
        await session.endSession();
      }
    }
  }
);

// Atualizar dados da filial
router.patch(
  "/:companyId/locations/:locationId",
  requireCompanyAccess(),
  requireModule("company"),
  requirePermission("company.manage_locations"),
  async (req, res) => {
    try {
      if (!mongoose.isValidObjectId(req.params.locationId)) {
        return sendError(res, 400, "Identificador da filial inválido.");
      }

      const location = await CompanyLocation.findOne({
        _id: req.params.locationId,
        companyId: req.company._id
      });

      if (!location) {
        return sendError(res, 404, "Filial não encontrada.");
      }

      if (!canAccessLocation(req, location)) {
        return sendError(res, 403, "Não tens acesso a esta filial.");
      }

      const fields = [
        "name",
        "description",
        "phone",
        "email",
        "address",
        "city",
        "province",
        "country"
      ];

      for (const field of fields) {
        if (req.body[field] !== undefined) {
          const limits = {
            name: 120,
            description: 1000,
            phone: 30,
            email: 150,
            address: 300,
            city: 100,
            province: 100,
            country: 2
          };

          location[field] = cleanString(
            req.body[field],
            limits[field]
          );

          if (field === "email") {
            location[field] = location[field].toLowerCase();
          }

          if (field === "country") {
            location[field] = location[field].toUpperCase();
          }
        }
      }

      if (req.body.coordinates !== undefined) {
        location.coordinates = req.body.coordinates;
      }

      if (req.body.openingHours !== undefined) {
        if (!Array.isArray(req.body.openingHours)) {
          return sendError(
            res,
            400,
            "O horário de funcionamento deve ser uma lista."
          );
        }

        location.openingHours = req.body.openingHours;
      }

      await location.save();

      await writeAuditLogFromRequest(req, {
        module: "company",
        action: "updated",
        entityType: "CompanyLocation",
        entityId: location._id,
        locationId: location._id,
        description: `Atualizou os dados da filial ${location.name}.`
      });

      return res.json({
        success: true,
        message: "Filial atualizada com sucesso.",
        location
      });
    } catch (error) {
      console.error("Erro ao atualizar filial:", error.message);

      if (error.name === "ValidationError") {
        return sendError(res, 400, "Os dados da filial são inválidos.");
      }

      return sendError(
        res,
        500,
        "Não foi possível atualizar a filial."
      );
    }
  }
);

// Ativar ou desativar filial
router.patch(
  "/:companyId/locations/:locationId/status",
  requireCompanyAccess(),
  requireModule("company"),
  requirePermission("company.manage_locations"),
  async (req, res) => {
    try {
      if (typeof req.body.isActive !== "boolean") {
        return sendError(
          res,
          400,
          "Indica se a filial deve ficar ativa ou inativa."
        );
      }

      if (!mongoose.isValidObjectId(req.params.locationId)) {
        return sendError(res, 400, "Identificador da filial inválido.");
      }

      const location = await CompanyLocation.findOne({
        _id: req.params.locationId,
        companyId: req.company._id
      });

      if (!location) {
        return sendError(res, 404, "Filial não encontrada.");
      }

      if (!canAccessLocation(req, location)) {
        return sendError(res, 403, "Não tens acesso a esta filial.");
      }

      if (!req.body.isActive && location.isMain) {
        return sendError(
          res,
          400,
          "Define outra filial como principal antes de desativar a sede."
        );
      }

      if (location.isActive === req.body.isActive) {
        return res.json({
          success: true,
          message: "O estado da filial já está atualizado.",
          location
        });
      }

      location.isActive = req.body.isActive;

      await location.save();

      await writeAuditLogFromRequest(req, {
        module: "company",
        action: req.body.isActive ? "activated" : "deactivated",
        entityType: "CompanyLocation",
        entityId: location._id,
        locationId: location._id,
        description: `${req.body.isActive ? "Ativou" : "Desativou"} a filial ${location.name}.`
      });

      return res.json({
        success: true,
        message: req.body.isActive
          ? "Filial ativada com sucesso."
          : "Filial desativada com sucesso.",
        location
      });
    } catch (error) {
      console.error("Erro ao alterar estado da filial:", error.message);

      return sendError(
        res,
        500,
        "Não foi possível alterar o estado da filial."
      );
    }
  }
);

// Definir filial principal
router.patch(
  "/:companyId/locations/:locationId/main",
  requireCompanyAccess(),
  requireModule("company"),
  requirePermission("company.manage_locations"),
  async (req, res) => {
    let session;

    try {
      // Apenas o proprietário pode alterar a filial principal.
      if (!req.companyAccess.isOwner) {
        return sendError(
          res,
          403,
          "Apenas o proprietário da empresa pode definir a filial principal."
        );
      }

      if (!mongoose.isValidObjectId(req.params.locationId)) {
        return sendError(res, 400, "Identificador da filial inválido.");
      }

      const location = await CompanyLocation.findOne({
        _id: req.params.locationId,
        companyId: req.company._id,
        isActive: true
      });

      if (!location) {
        return sendError(
          res,
          404,
          "Filial não encontrada ou inativa."
        );
      }

      session = await mongoose.startSession();

      await session.withTransaction(async () => {
        await CompanyLocation.updateMany(
          {
            companyId: req.company._id,
            isMain: true
          },
          {
            $set: { isMain: false }
          },
          { session }
        );

        location.isMain = true;

        await location.save({ session });

        await writeAuditLogFromRequest(req, {
          module: "company",
          action: "updated",
          entityType: "CompanyLocation",
          entityId: location._id,
          locationId: location._id,
          description: `Definiu ${location.name} como filial principal.`,
          metadata: {
            isMain: true
          },
          session
        });
      });

      return res.json({
        success: true,
        message: "Filial principal atualizada com sucesso.",
        location
      });
    } catch (error) {
      console.error("Erro ao definir filial principal:", error.message);

      return sendError(
        res,
        500,
        "Não foi possível definir a filial principal."
      );
    } finally {
      if (session) {
        await session.endSession();
      }
    }
  }
);

export default router;
