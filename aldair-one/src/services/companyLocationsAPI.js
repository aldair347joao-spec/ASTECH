
import { apiRequest } from "./api";

const BASE_URL = "/api/company-locations";

export const companyLocationsAPI = {
  create: (companyId, locationData) =>
    apiRequest(
      `${BASE_URL}/${encodeURIComponent(companyId)}/locations`,
      {
        method: "POST",
        body: JSON.stringify(locationData)
      }
    ),

  update: (companyId, locationId, locationData) =>
    apiRequest(
      `${BASE_URL}/${encodeURIComponent(companyId)}/locations/${encodeURIComponent(locationId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(locationData)
      }
    ),

  updateStatus: (companyId, locationId, isActive) =>
    apiRequest(
      `${BASE_URL}/${encodeURIComponent(companyId)}/locations/${encodeURIComponent(locationId)}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ isActive })
      }
    ),

  setMain: (companyId, locationId) =>
    apiRequest(
      `${BASE_URL}/${encodeURIComponent(companyId)}/locations/${encodeURIComponent(locationId)}/main`,
      {
        method: "PATCH"
      }
    )
};

export default companyLocationsAPI;
