
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Package,
  UserRound,
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowLeftRight,
  Eye,
  X
} from "lucide-react";

import { apiRequest } from "../services/api";

const MOVEMENT_LABELS = {
  initial_stock: "Stock inicial",
  purchase: "Compra",
  sale: "Venda",
  sale_return: "Devolução de venda",
  purchase_return: "Devolução de compra",
  transfer_out: "Transferência enviada",
  transfer_in: "Transferência recebida",
  adjustment_in: "Ajuste de entrada",
  adjustment_out: "Ajuste de saída",
  damaged: "Produto danificado",
  lost: "Produto perdido",
  consumption: "Consumo",
  reservation: "Reserva",
  reservation_release: "Libertação de reserva"
};

const MOVEMENT_ICONS = {
  initial_stock: Package,
  purchase: ArrowDownToLine,
  sale: ArrowUpFromLine,
  sale_return: ArrowDownToLine,
  purchase_return: ArrowUpFromLine,
  transfer_out: ArrowLeftRight,
  transfer_in: ArrowLeftRight,
  adjustment_in: ArrowDownToLine,
  adjustment_out: ArrowUpFromLine
};

const EMPTY_FILTERS = {
  locationId: "",
  productId: "",
  type: "",
  createdBy: "",
  startDate: "",
  endDate: "",
  search: ""
};

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("pt-AO", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(date);
}

function formatNumber(value) {
  return new Intl.NumberFormat("pt-AO", {
    maximumFractionDigits: 3
  }).format(Number(value || 0));
}

function formatCurrency(value) {
  return new Intl.NumberFormat("pt-AO", {
    style: "currency",
    currency: "AOA",
    maximumFractionDigits: 2
  }).format(Number(value || 0));
}

function getMovementColor(type) {
  if (
    [
      "purchase",
      "initial_stock",
      "sale_return",
      "transfer_in",
      "adjustment_in"
    ].includes(type)
  ) {
    return "positive";
  }

  if (
    [
      "sale",
      "purchase_return",
      "transfer_out",
      "adjustment_out",
      "damaged",
      "lost",
      "consumption"
    ].includes(type)
  ) {
    return "negative";
  }

  return "neutral";
}

function getMovementDirection(type) {
  if (
    [
      "purchase",
      "initial_stock",
      "sale_return",
      "transfer_in",
      "adjustment_in"
    ].includes(type)
  ) {
    return "Entrada";
  }

  if (
    [
      "sale",
      "purchase_return",
      "transfer_out",
      "adjustment_out",
      "damaged",
      "lost",
      "consumption"
    ].includes(type)
  ) {
    return "Saída";
  }

  return "Operação";
}

function InventoryMovementsPanel({
  companyId,
  locations = [],
  products = [],
  users = [],
  allowAllLocations = true,
  defaultLocationId = ""
}) {
  const initialLocationId = allowAllLocations
    ? ""
    : String(
        defaultLocationId ||
        locations[0]?._id ||
        ""
      );

  const initialFilters = {
    ...EMPTY_FILTERS,
    locationId: initialLocationId
  };

  const [filters, setFilters] = useState(initialFilters);
  const [appliedFilters, setAppliedFilters] = useState(initialFilters);

  const [movements, setMovements] = useState([]);

  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0
  });

  const [selectedMovement, setSelectedMovement] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadMovements = useCallback(async (page = 1) => {
    if (!companyId) {
      setMovements([]);
      setError("Seleciona uma empresa para consultar os movimentos.");
      return;
    }

    if (!allowAllLocations && !appliedFilters.locationId) {
      setMovements([]);
      setError(
        "Seleciona uma filial autorizada para consultar os movimentos."
      );
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const query = new URLSearchParams();

      Object.entries(appliedFilters).forEach(([key, value]) => {
        if (value) query.set(key, value);
      });

      query.set("page", String(page));
      query.set("limit", "20");

      const response = await apiRequest(
        `/api/inventory-movements/${encodeURIComponent(companyId)}/movements?${query.toString()}`
      );

      setMovements(response.movements || []);

      setPagination(
        response.pagination || {
          page: 1,
          limit: 20,
          total: 0,
          totalPages: 0
        }
      );
    } catch (requestError) {
      setMovements([]);

      setError(
        requestError.message ||
        "Não foi possível carregar o histórico de movimentos."
      );
    } finally {
      setLoading(false);
    }
  }, [companyId, appliedFilters, allowAllLocations]);

  useEffect(() => {
    if (companyId) {
      loadMovements(1);
    }
  }, [companyId, loadMovements]);

  function updateFilter(event) {
    const { name, value } = event.target;

    setFilters(current => ({
      ...current,
      [name]: value
    }));
  }

  function applyFilters(event) {
    event.preventDefault();

    if (!allowAllLocations && !filters.locationId) {
      setError("Seleciona uma filial autorizada.");
      return;
    }

    setAppliedFilters({ ...filters });
  }

  function clearFilters() {
    const nextFilters = {
      ...EMPTY_FILTERS,
      locationId: allowAllLocations
        ? ""
        : initialLocationId
    };

    setFilters(nextFilters);
    setAppliedFilters(nextFilters);
  }

  function changePage(nextPage) {
    if (
      nextPage < 1 ||
      nextPage > pagination.totalPages ||
      loading
    ) {
      return;
    }

    loadMovements(nextPage);
  }

  const hasActiveFilters = Object.values(appliedFilters).some(Boolean);

  return (
    <section className="inventory-history">
      <style>{`
        .inventory-history {
          color: #e8edf7;
          width: 100%;
        }

        .inventory-history * {
          box-sizing: border-box;
        }

        .inventory-history-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 16px;
          margin-bottom: 24px;
        }

        .inventory-history-title {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .inventory-history-icon {
          width: 46px;
          height: 46px;
          display: grid;
          place-items: center;
          border-radius: 13px;
          color: #8db5ff;
          background: rgba(65, 116, 205, .15);
        }

        .inventory-history h2 {
          margin: 0;
          font-size: 23px;
          font-weight: 750;
        }

        .inventory-history-subtitle {
          margin: 6px 0 0;
          color: #96a3b8;
          font-size: 13px;
        }

        .inventory-history-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 40px;
          padding: 9px 14px;
          border: 1px solid #33435e;
          border-radius: 9px;
          color: #e8edf7;
          background: #182338;
          font-weight: 650;
          cursor: pointer;
        }

        .inventory-history-button:disabled {
          opacity: .5;
          cursor: not-allowed;
        }

        .inventory-history-filters {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 13px;
          padding: 18px;
          margin-bottom: 18px;
          border: 1px solid #26354c;
          border-radius: 14px;
          background: #111c2e;
        }

        .inventory-history-field {
          display: flex;
          flex-direction: column;
          gap: 7px;
          min-width: 0;
        }

        .inventory-history-field label {
          color: #aebbd0;
          font-size: 12px;
          font-weight: 650;
        }

        .inventory-history-field input,
        .inventory-history-field select {
          width: 100%;
          min-width: 0;
          height: 42px;
          padding: 0 11px;
          border: 1px solid #34445d;
          border-radius: 8px;
          outline: none;
          color: #edf2fa;
          background: #0b1424;
          font-size: 13px;
        }

        .inventory-history-field input:focus,
        .inventory-history-field select:focus {
          border-color: #6799ed;
        }

        .inventory-history-field option {
          background: #111c2e;
        }

        .inventory-history-search {
          grid-column: span 2;
        }

        .inventory-history-filter-actions {
          display: flex;
          align-items: flex-end;
          gap: 9px;
        }

        .inventory-history-primary {
          border-color: #477fd5;
          color: white;
          background: #2866c5;
        }

        .inventory-history-secondary {
          color: #bdc8d9;
          background: transparent;
        }

        .inventory-history-summary {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          margin: 18px 0 12px;
          color: #aab7cb;
          font-size: 13px;
        }

        .inventory-history-table-wrap {
          width: 100%;
          overflow-x: auto;
          border: 1px solid #26354c;
          border-radius: 13px;
          background: #111c2e;
        }

        .inventory-history-table {
          width: 100%;
          min-width: 850px;
          border-collapse: collapse;
          text-align: left;
        }

        .inventory-history-table th {
          padding: 14px 13px;
          color: #91a1ba;
          background: #17243a;
          font-size: 11px;
          font-weight: 750;
          text-transform: uppercase;
          letter-spacing: .045em;
          white-space: nowrap;
        }

        .inventory-history-table td {
          padding: 14px 13px;
          border-top: 1px solid #25344a;
          color: #dce5f2;
          font-size: 13px;
          vertical-align: middle;
        }

        .inventory-history-product {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .inventory-history-product strong {
          color: #f2f5fa;
          font-weight: 650;
        }

        .inventory-history-product small {
          color: #8e9db4;
          font-size: 11px;
        }

        .inventory-history-type {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          white-space: nowrap;
        }

        .inventory-history-type.positive {
          color: #65d6a1;
        }

        .inventory-history-type.negative {
          color: #ff8f8f;
        }

        .inventory-history-type.neutral {
          color: #a9c2ec;
        }

        .inventory-history-quantity {
          font-weight: 750;
          white-space: nowrap;
        }

        .inventory-history-actor {
          display: flex;
          align-items: center;
          gap: 7px;
          color: #b9c5d7;
        }

        .inventory-history-details {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 34px;
          height: 34px;
          border: 1px solid #34445d;
          border-radius: 8px;
          color: #a9c8ff;
          background: #17243a;
          cursor: pointer;
        }

        .inventory-history-empty {
          padding: 42px 18px;
          text-align: center;
          color: #9aa9bf;
        }

        .inventory-history-empty svg {
          margin-bottom: 10px;
          color: #6f89ae;
        }

        .inventory-history-error {
          padding: 13px 15px;
          margin: 12px 0;
          border: 1px solid rgba(239, 100, 100, .35);
          border-radius: 9px;
          color: #ffaaaa;
          background: rgba(160, 45, 45, .12);
          font-size: 13px;
        }

        .inventory-history-pagination {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          padding: 15px 0;
          color: #9eacc1;
          font-size: 13px;
        }

        .inventory-history-page-actions {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .inventory-history-page-actions button {
          width: 36px;
          height: 36px;
          display: grid;
          place-items: center;
          border: 1px solid #34445d;
          border-radius: 8px;
          color: #dce5f2;
          background: #17243a;
          cursor: pointer;
        }

        .inventory-history-page-actions button:disabled {
          opacity: .4;
          cursor: not-allowed;
        }

        .inventory-history-modal-backdrop {
          position: fixed;
          inset: 0;
          z-index: 1000;
          display: grid;
          place-items: center;
          padding: 16px;
          background: rgba(2, 7, 16, .78);
        }

        .inventory-history-modal {
          width: min(100%, 540px);
          max-height: 85vh;
          overflow-y: auto;
          padding: 22px;
          border: 1px solid #34445d;
          border-radius: 16px;
          color: #e8edf7;
          background: #111c2e;
          box-shadow: 0 24px 80px rgba(0, 0, 0, .4);
        }

        .inventory-history-modal-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          margin-bottom: 18px;
        }

        .inventory-history-modal-header h3 {
          margin: 0;
          font-size: 18px;
        }

        .inventory-history-modal-close {
          display: grid;
          place-items: center;
          width: 35px;
          height: 35px;
          border: 1px solid #34445d;
          border-radius: 8px;
          color: #dce5f2;
          background: #17243a;
          cursor: pointer;
        }

        .inventory-history-detail-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 14px;
        }

        .inventory-history-detail {
          padding: 12px;
          border: 1px solid #2a3a52;
          border-radius: 9px;
          background: #0c1627;
          overflow-wrap: anywhere;
        }

        .inventory-history-detail small {
          display: block;
          margin-bottom: 6px;
          color: #91a1ba;
          font-size: 11px;
        }

        .inventory-history-detail strong {
          font-size: 13px;
          font-weight: 650;
        }

        .inventory-history-detail.full {
          grid-column: 1 / -1;
        }

        @media (max-width: 900px) {
          .inventory-history-filters {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 560px) {
          .inventory-history-header {
            flex-direction: column;
          }

          .inventory-history-header > button {
            width: 100%;
          }

          .inventory-history-filters {
            grid-template-columns: 1fr;
            padding: 14px;
          }

          .inventory-history-search {
            grid-column: auto;
          }

          .inventory-history-filter-actions {
            align-items: stretch;
          }

          .inventory-history-filter-actions button {
            flex: 1;
          }

          .inventory-history-summary,
          .inventory-history-pagination {
            align-items: flex-start;
            flex-direction: column;
          }

          .inventory-history-detail-grid {
            grid-template-columns: 1fr;
          }

          .inventory-history-detail.full {
            grid-column: auto;
          }
        }
      `}</style>

      <div className="inventory-history-header">
        <div className="inventory-history-title">
          <div className="inventory-history-icon">
            <Activity size={24} />
          </div>

          <div>
            <h2>Histórico de movimentos</h2>
            <p className="inventory-history-subtitle">
              Consulta as entradas, saídas e transferências de stock.
            </p>
          </div>
        </div>

        <button
          type="button"
          className="inventory-history-button"
          onClick={() => loadMovements(pagination.page || 1)}
          disabled={loading || !companyId}
        >
          <RefreshCw size={16} />
          Atualizar
        </button>
      </div>

      <form
        className="inventory-history-filters"
        onSubmit={applyFilters}
      >
        <div className="inventory-history-field">
          <label htmlFor="movement-location">Filial</label>

          <select
            id="movement-location"
            name="locationId"
            value={filters.locationId}
            onChange={updateFilter}
          >
            {allowAllLocations && (
              <option value="">Todas as filiais</option>
            )}

            {locations.map(location => (
              <option key={location._id} value={location._id}>
                {location.name}
              </option>
            ))}
          </select>
        </div>

        <div className="inventory-history-field">
          <label htmlFor="movement-product">Produto</label>

          <select
            id="movement-product"
            name="productId"
            value={filters.productId}
            onChange={updateFilter}
          >
            <option value="">Todos os produtos</option>

            {products.map(product => (
              <option key={product._id} value={product._id}>
                {product.name} {product.sku ? `(${product.sku})` : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="inventory-history-field">
          <label htmlFor="movement-type">Tipo de operação</label>

          <select
            id="movement-type"
            name="type"
            value={filters.type}
            onChange={updateFilter}
          >
            <option value="">Todas as operações</option>

            {Object.entries(MOVEMENT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="inventory-history-field">
          <label htmlFor="movement-user">Utilizador</label>

          <select
            id="movement-user"
            name="createdBy"
            value={filters.createdBy}
            onChange={updateFilter}
          >
            <option value="">Todos os utilizadores</option>

            {users.map(item => (
              <option key={item._id} value={item._id}>
                {item.name || item.email}
              </option>
            ))}
          </select>
        </div>

        <div className="inventory-history-field">
          <label htmlFor="movement-start">Data inicial</label>

          <input
            id="movement-start"
            type="date"
            name="startDate"
            value={filters.startDate}
            onChange={updateFilter}
          />
        </div>

        <div className="inventory-history-field">
          <label htmlFor="movement-end">Data final</label>

          <input
            id="movement-end"
            type="date"
            name="endDate"
            value={filters.endDate}
            onChange={updateFilter}
          />
        </div>

        <div className="inventory-history-field inventory-history-search">
          <label htmlFor="movement-search">
            Pesquisar motivo ou referência
          </label>

          <input
            id="movement-search"
            type="search"
            name="search"
            placeholder="Escreve pelo menos 2 caracteres..."
            value={filters.search}
            onChange={updateFilter}
          />
        </div>

        <div className="inventory-history-filter-actions">
          <button
            type="submit"
            className="inventory-history-button inventory-history-primary"
            disabled={loading}
          >
            <Search size={16} />
            Filtrar
          </button>

          <button
            type="button"
            className="inventory-history-button inventory-history-secondary"
            onClick={clearFilters}
            disabled={loading}
          >
            Limpar
          </button>
        </div>
      </form>

      {error && (
        <div className="inventory-history-error" role="alert">
          {error}
        </div>
      )}

      <div className="inventory-history-summary">
        <span>
          {pagination.total} movimento(s) encontrado(s)
        </span>

        {hasActiveFilters && (
          <span>Filtros aplicados</span>
        )}
      </div>

      <div className="inventory-history-table-wrap">
        <table className="inventory-history-table">
          <thead>
            <tr>
              <th>Data</th>
              <th>Produto</th>
              <th>Operação</th>
              <th>Quantidade</th>
              <th>Filial</th>
              <th>Utilizador</th>
              <th>Detalhes</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan="7">
                  <div className="inventory-history-empty">
                    A carregar movimentos...
                  </div>
                </td>
              </tr>
            ) : movements.length === 0 ? (
              <tr>
                <td colSpan="7">
                  <div className="inventory-history-empty">
                    <Activity size={30} />
                    <div>
                      Ainda não existem movimentos para apresentar.
                    </div>
                  </div>
                </td>
              </tr>
            ) : (
              movements.map(movement => {
                const Icon =
                  MOVEMENT_ICONS[movement.type] || Activity;

                const color = getMovementColor(movement.type);
                const product = movement.productId || {};
                const location = movement.locationId || {};
                const actor = movement.createdBy || {};

                return (
                  <tr key={movement._id}>
                    <td>{formatDate(movement.createdAt)}</td>

                    <td>
                      <div className="inventory-history-product">
                        <strong>
                          {product.name || "Produto removido"}
                        </strong>

                        <small>
                          {product.sku || product.barcode || "Sem código"}
                        </small>
                      </div>
                    </td>

                    <td>
                      <span className={`inventory-history-type ${color}`}>
                        <Icon size={15} />
                        {MOVEMENT_LABELS[movement.type] || movement.type}
                      </span>
                    </td>

                    <td>
                      <span className="inventory-history-quantity">
                        {formatNumber(movement.quantity)}{" "}
                        {product.unit || ""}
                      </span>
                    </td>

                    <td>{location.name || "—"}</td>

                    <td>
                      <span className="inventory-history-actor">
                        <UserRound size={14} />
                        {actor.name || actor.email || "Sistema"}
                      </span>
                    </td>

                    <td>
                      <button
                        type="button"
                        className="inventory-history-details"
                        title="Ver detalhes"
                        aria-label="Ver detalhes do movimento"
                        onClick={() => setSelectedMovement(movement)}
                      >
                        <Eye size={16} />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="inventory-history-pagination">
        <span>
          Página {pagination.page || 1} de {pagination.totalPages || 1}
        </span>

        <div className="inventory-history-page-actions">
          <button
            type="button"
            onClick={() => changePage(pagination.page - 1)}
            disabled={loading || pagination.page <= 1}
            aria-label="Página anterior"
          >
            <ChevronLeft size={18} />
          </button>

          <button
            type="button"
            onClick={() => changePage(pagination.page + 1)}
            disabled={
              loading ||
              pagination.page >= pagination.totalPages
            }
            aria-label="Página seguinte"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      {selectedMovement && (
        <div
          className="inventory-history-modal-backdrop"
          onMouseDown={event => {
            if (event.target === event.currentTarget) {
              setSelectedMovement(null);
            }
          }}
        >
          <section
            className="inventory-history-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="movement-detail-title"
          >
            <div className="inventory-history-modal-header">
              <h3 id="movement-detail-title">
                Detalhes do movimento
              </h3>

              <button
                type="button"
                className="inventory-history-modal-close"
                onClick={() => setSelectedMovement(null)}
                aria-label="Fechar detalhes"
              >
                <X size={18} />
              </button>
            </div>

            <div className="inventory-history-detail-grid">
              <div className="inventory-history-detail">
                <small>Produto</small>
                <strong>
                  {selectedMovement.productId?.name || "Produto removido"}
                </strong>
              </div>

              <div className="inventory-history-detail">
                <small>Operação</small>
                <strong>
                  {MOVEMENT_LABELS[selectedMovement.type] ||
                    selectedMovement.type}
                </strong>
              </div>

              <div className="inventory-history-detail">
                <small>Quantidade</small>
                <strong>
                  {formatNumber(selectedMovement.quantity)}{" "}
                  {selectedMovement.productId?.unit || ""}
                </strong>
              </div>

              <div className="inventory-history-detail">
                <small>Direção</small>
                <strong>
                  {getMovementDirection(selectedMovement.type)}
                </strong>
              </div>

              <div className="inventory-history-detail">
                <small>Filial</small>
                <strong>
                  {selectedMovement.locationId?.name || "—"}
                </strong>
              </div>

              <div className="inventory-history-detail">
                <small>Utilizador</small>
                <strong>
                  {selectedMovement.createdBy?.name ||
                    selectedMovement.createdBy?.email ||
                    "Sistema"}
                </strong>
              </div>

              <div className="inventory-history-detail">
                <small>Data</small>
                <strong>
                  {formatDate(selectedMovement.createdAt)}
                </strong>
              </div>

              <div className="inventory-history-detail">
                <small>Referência</small>
                <strong>
                  {selectedMovement.operationId || "—"}
                </strong>
              </div>

              {selectedMovement.destinationLocationId && (
                <div className="inventory-history-detail">
                  <small>Filial de destino</small>
                  <strong>
                    {selectedMovement.destinationLocationId.name || "—"}
                  </strong>
                </div>
              )}

              {selectedMovement.unitCost !== undefined && (
                <div className="inventory-history-detail">
                  <small>Custo unitário</small>
                  <strong>
                    {formatCurrency(selectedMovement.unitCost)}
                  </strong>
                </div>
              )}

              {selectedMovement.totalCost !== undefined && (
                <div className="inventory-history-detail">
                  <small>Custo total</small>
                  <strong>
                    {formatCurrency(selectedMovement.totalCost)}
                  </strong>
                </div>
              )}

              <div className="inventory-history-detail full">
                <small>Motivo</small>
                <strong>
                  {selectedMovement.reason || "Não indicado"}
                </strong>
              </div>

              <div className="inventory-history-detail full">
                <small>Observações</small>
                <strong>
                  {selectedMovement.notes || "Sem observações"}
                </strong>
              </div>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

export default InventoryMovementsPanel;
