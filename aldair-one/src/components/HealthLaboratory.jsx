
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  Download,
  FileText,
  FlaskConical,
  Home,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
  ShoppingBag,
  Clock3,
  ShieldCheck,
  Route,
  Timer
} from "lucide-react";

import {
  CircleMarker,
  MapContainer,
  Popup,
  TileLayer,
  Polyline,
  useMap
} from "react-leaflet";

import "leaflet/dist/leaflet.css";
import { healthLaboratoryAPI } from "../services/api";
import "./HealthLaboratory.css";

const PERIODS = [
  { value: "08-10", label: "08h–10h" },
  { value: "10-12", label: "10h–12h" },
  { value: "13-15", label: "13h–15h" },
  { value: "15-17", label: "15h–17h" }
];

const STATUS_LABELS = {
  pending_review: "Em análise",
  quote_sent: "Orçamento enviado",
  awaiting_confirmation: "A aguardar confirmação",
  scheduled: "Agendado",
  technician_assigned: "Técnico atribuído",
  on_the_way: "Técnico a caminho",
  collected: "Amostra recolhida",
  processing: "Em processamento",
  results_available: "Resultados disponíveis",
  cancelled: "Cancelado",
  rejected: "Não aceite"
};

const money = value =>
  new Intl.NumberFormat("pt-AO", {
    style: "currency",
    currency: "AOA",
    maximumFractionDigits: 0
  }).format(Number(value || 0));

const dateLabel = value => {
  if (!value) return "Por confirmar";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Por confirmar";
  }

  return new Intl.DateTimeFormat("pt-AO", {
    dateStyle: "medium"
  }).format(date);
};

const timeLabel = value => {
  if (!value) return "Não disponível";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Não disponível";
  }

  return date.toLocaleTimeString("pt-AO", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
};

// ==========================================
// FUNÇÕES DE DISTÂNCIA E TEMPO
// ==========================================

function calculateDistance(lat1, lon1, lat2, lon2) {
  const earthRadius = 6371000;
  const toRadians = value => value * Math.PI / 180;

  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
    Math.cos(toRadians(lat2)) *
    Math.sin(dLon / 2) ** 2;

  return earthRadius * 2 * Math.atan2(
    Math.sqrt(a),
    Math.sqrt(1 - a)
  );
}

function formatDistance(meters) {
  if (!Number.isFinite(meters)) return "—";

  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }

  return `${(meters / 1000).toFixed(1).replace(".", ",")} km`;
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) return "A calcular";

  const minutes = Math.max(0, Math.ceil(seconds / 60));

  if (minutes < 1) return "Menos de 1 min";

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  if (hours > 0) {
    return remainingMinutes > 0
      ? `${hours} h ${remainingMinutes} min`
      : `${hours} h`;
  }

  return `${minutes} min`;
}

function getArrivalTime(seconds) {
  if (!Number.isFinite(seconds)) return "A calcular";

  const arrival = new Date(Date.now() + Math.max(0, seconds) * 1000);

  return arrival.toLocaleTimeString("pt-AO", {
    hour: "2-digit",
    minute: "2-digit"
  });
}

// ==========================================
// ACTUALIZAR CENTRO DO MAPA
// ==========================================

function TechnicianMapUpdater({ latitude, longitude }) {
  const map = useMap();

  useEffect(() => {
    map.flyTo(
      [latitude, longitude],
      Math.max(map.getZoom(), 15),
      {
        animate: true,
        duration: 1.2
      }
    );
  }, [latitude, longitude, map]);

  return null;
}

// ==========================================
// PARTILHA GPS DO PACIENTE COM O TÉCNICO
// ==========================================

function PatientLocationShare({ requestId }) {
  const [sharing, setSharing] = useState(false);
  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [position, setPosition] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const watchIdRef = useRef(null);
  const lastSentAtRef = useRef(0);
  const startedRef = useRef(false);
  const mountedRef = useRef(true);

  const clearGPSWatch = () => {
    if (
      watchIdRef.current !== null &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  };

  const stopServerSharing = async () => {
    if (!startedRef.current) return;

    startedRef.current = false;

    try {
      await healthLaboratoryAPI.stopLocationSharing(requestId);
    } catch (err) {
      console.error(
        "Erro ao terminar partilha GPS do paciente:",
        err
      );
    }
  };

  const stopSharing = async () => {
    setStopping(true);
    setError("");
    setNotice("");

    clearGPSWatch();
    await stopServerSharing();

    if (mountedRef.current) {
      setSharing(false);
      setStarting(false);
      setStopping(false);
      setNotice("A partilha da tua localização foi terminada.");
    }
  };

  const handlePosition = async gpsPosition => {
    const coordinates = {
      latitude: gpsPosition.coords.latitude,
      longitude: gpsPosition.coords.longitude,
      accuracy: gpsPosition.coords.accuracy,
      heading: gpsPosition.coords.heading,
      speed: gpsPosition.coords.speed
    };

    if (mountedRef.current) {
      setPosition(coordinates);
      setError("");
    }

    const now = Date.now();

    if (now - lastSentAtRef.current < 2500) {
      return;
    }

    lastSentAtRef.current = now;

    try {
      await healthLaboratoryAPI.updatePatientLocation(
        requestId,
        coordinates
      );
    } catch (err) {
      console.error("Erro ao actualizar localização:", err);

      if (mountedRef.current) {
        setError(
          "A localização foi obtida, mas não foi possível actualizar o servidor. Verifica a ligação à internet."
        );
      }
    }
  };

  const handlePositionError = async gpsError => {
    let message = "Não foi possível obter a tua localização.";

    if (gpsError.code === 1) {
      message =
        "A permissão de localização foi recusada. Autoriza o acesso ao GPS nas definições do navegador.";
    } else if (gpsError.code === 2) {
      message =
        "A tua localização está indisponível. Verifica se o GPS está activo.";
    } else if (gpsError.code === 3) {
      message =
        "O tempo para obter a localização terminou. Tenta novamente.";
    }

    clearGPSWatch();
    await stopServerSharing();

    if (mountedRef.current) {
      setSharing(false);
      setStarting(false);
      setError(message);
    }
  };

  const startSharing = async () => {
    setError("");
    setNotice("");
    setPosition(null);

    if (!navigator.geolocation) {
      setError("Este navegador não suporta a localização GPS.");
      return;
    }

    if (!window.isSecureContext) {
      setError("A localização GPS exige uma ligação segura HTTPS.");
      return;
    }

    setStarting(true);

    try {
      await healthLaboratoryAPI.startLocationSharing(requestId);
      startedRef.current = true;

      if (!mountedRef.current) {
        await stopServerSharing();
        return;
      }

      setSharing(true);
      setNotice(
        "Partilha autorizada. A obter a tua localização..."
      );

      watchIdRef.current =
        navigator.geolocation.watchPosition(
          handlePosition,
          handlePositionError,
          {
            enableHighAccuracy: true,
            maximumAge: 2000,
            timeout: 20000
          }
        );
    } catch (err) {
      setError(
        err.message ||
        "Não foi possível iniciar a partilha da localização."
      );

      await stopServerSharing();
    } finally {
      if (mountedRef.current) {
        setStarting(false);
      }
    }
  };

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      clearGPSWatch();

      if (startedRef.current) {
        startedRef.current = false;

        healthLaboratoryAPI
          .stopLocationSharing(requestId)
          .catch(err => {
            console.error(
              "Não foi possível terminar a partilha GPS:",
              err
            );
          });
      }
    };
  }, [requestId]);

  return (
    <div className="lab-patient-gps">
      <div className="lab-patient-gps-heading">
        <div className="lab-patient-gps-icon">
          <Navigation size={19} />
        </div>

        <div>
          <strong>Partilhar a minha localização</strong>
          <span>
            Permite que o técnico encontre o local da recolha.
          </span>
        </div>

        <span
          className={`lab-patient-gps-status ${
            sharing ? "active" : ""
          }`}
        >
          <span className="lab-patient-gps-dot" />
          {sharing ? "Partilha activa" : "Inactiva"}
        </span>
      </div>

      <p className="lab-patient-gps-description">
        A tua localização será partilhada com o técnico
        atribuído a este pedido, para facilitar a deslocação
        até à tua morada.
      </p>

      {position && (
        <div className="lab-patient-gps-coordinates">
          <span>
            <MapPin size={15} />
            Localização GPS obtida
          </span>

          <small>
            Latitude: {position.latitude.toFixed(6)}
          </small>

          <small>
            Longitude: {position.longitude.toFixed(6)}
          </small>

          {Number.isFinite(Number(position.accuracy)) && (
            <small>
              Precisão aproximada: ±
              {Math.round(position.accuracy)} m
            </small>
          )}
        </div>
      )}

      {error && (
        <div className="lab-patient-gps-message error">
          <MapPin size={16} />
          {error}
        </div>
      )}

      {notice && !error && (
        <div className="lab-patient-gps-message">
          <CheckCircle2 size={16} />
          {notice}
        </div>
      )}

      <div className="lab-patient-gps-actions">
        {!sharing ? (
          <button
            type="button"
            className="lab-patient-gps-button start"
            onClick={startSharing}
            disabled={starting || stopping}
          >
            {starting ? (
              <>
                <RefreshCw size={17} className="lab-spin" />
                A iniciar partilha...
              </>
            ) : (
              <>
                <Navigation size={17} />
                Partilhar a minha localização
              </>
            )}
          </button>
        ) : (
          <button
            type="button"
            className="lab-patient-gps-button stop"
            onClick={stopSharing}
            disabled={stopping}
          >
            {stopping ? (
              <>
                <RefreshCw size={17} className="lab-spin" />
                A terminar...
              </>
            ) : (
              <>
                <MapPin size={17} />
                Terminar partilha
              </>
            )}
          </button>
        )}
      </div>

      <small className="lab-patient-gps-disclaimer">
        A partilha só começa com a tua autorização. Podes
        terminá-la a qualquer momento. Mantém esta página
        aberta para permitir actualizações da localização.
      </small>
    </div>
  );
}

// ==========================================
// MAPA GPS DO TÉCNICO + ETA
// ==========================================

function TechnicianLiveMap({ requestId }) {
  const [location, setLocation] = useState(null);
  const [destination, setDestination] = useState(null);
  const [enabled, setEnabled] = useState(false);
  const [loadingLocation, setLoadingLocation] = useState(true);
  const [locationError, setLocationError] = useState("");

  const [routeCoordinates, setRouteCoordinates] = useState([]);
  const [routeDistance, setRouteDistance] = useState(null);
  const [routeDuration, setRouteDuration] = useState(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState("");

  const [clockNow, setClockNow] = useState(Date.now());

  const lastRouteRef = useRef(null);
  const routeRequestRef = useRef(false);

  // Actualiza o relógio para a contagem decrescente
  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockNow(Date.now());
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  // Consulta a posição do técnico e o destino do paciente
  useEffect(() => {
    let active = true;
    let intervalId = null;

    const loadLocation = async () => {
      try {
        const data =
          await healthLaboratoryAPI.getTechnicianLiveLocation(
            requestId
          );

        if (!active) return;

        const isAvailable = Boolean(
          data?.enabled &&
          data?.available &&
          data?.location
        );

        setEnabled(isAvailable);
        setLocation(isAvailable ? data.location : null);

        setDestination(
          data?.destinationAvailable && data?.destination
            ? data.destination
            : null
        );

        setLocationError("");
      } catch (error) {
        if (!active) return;

        setLocationError(
          error.message ||
          "Não foi possível consultar a localização do técnico."
        );
      } finally {
        if (active) {
          setLoadingLocation(false);
        }
      }
    };

    loadLocation();
    intervalId = window.setInterval(loadLocation, 6000);

    return () => {
      active = false;

      if (intervalId) {
        window.clearInterval(intervalId);
      }
    };
  }, [requestId]);

  // Calcula ou actualiza o percurso rodoviário
  useEffect(() => {
    if (!location || !destination || !enabled) {
      setRouteCoordinates([]);
      setRouteDistance(null);
      setRouteDuration(null);
      lastRouteRef.current = null;
      return;
    }

    const technicianLat = Number(location.latitude);
    const technicianLon = Number(location.longitude);
    const patientLat = Number(destination.latitude);
    const patientLon = Number(destination.longitude);

    if (
      !Number.isFinite(technicianLat) ||
      !Number.isFinite(technicianLon) ||
      !Number.isFinite(patientLat) ||
      !Number.isFinite(patientLon)
    ) {
      return;
    }

    const previous = lastRouteRef.current;

    const movedMeters = previous
      ? calculateDistance(
          previous.latitude,
          previous.longitude,
          technicianLat,
          technicianLon
        )
      : Infinity;

    const destinationChanged = previous
      ? calculateDistance(
          previous.destinationLatitude,
          previous.destinationLongitude,
          patientLat,
          patientLon
        ) > 20
      : true;

    const enoughTimePassed = previous
      ? Date.now() - previous.calculatedAt > 30000
      : true;

    // Evita pedidos de rota desnecessários
    if (
      previous &&
      movedMeters < 35 &&
      !destinationChanged &&
      !enoughTimePassed
    ) {
      return;
    }

    if (routeRequestRef.current) return;

    let active = true;
    routeRequestRef.current = true;
    setRouteLoading(true);
    setRouteError("");

    const calculateRoute = async () => {
      try {
        const url =
          "https://router.project-osrm.org/route/v1/driving/" +
          `${technicianLon},${technicianLat};${patientLon},${patientLat}` +
          "?overview=full&geometries=geojson&steps=false";

        const response = await fetch(url);

        if (!response.ok) {
          throw new Error("O serviço de rotas não respondeu.");
        }

        const result = await response.json();

        if (
          result.code !== "Ok" ||
          !result.routes?.length
        ) {
          throw new Error(
            "Não foi possível encontrar um percurso rodoviário."
          );
        }

        const route = result.routes[0];

        if (!active) return;

        const coordinates = (
          route.geometry?.coordinates || []
        ).map(([longitude, latitude]) => [
          latitude,
          longitude
        ]);

        setRouteCoordinates(coordinates);
        setRouteDistance(route.distance);
        setRouteDuration(route.duration);

        lastRouteRef.current = {
          latitude: technicianLat,
          longitude: technicianLon,
          destinationLatitude: patientLat,
          destinationLongitude: patientLon,
          calculatedAt: Date.now()
        };
      } catch (error) {
        if (!active) return;

        console.error("Erro ao calcular percurso:", error);

        setRouteError(
          "Não foi possível actualizar o percurso neste momento."
        );
      } finally {
        if (active) {
          setRouteLoading(false);
        }

        routeRequestRef.current = false;
      }
    };

    calculateRoute();

    return () => {
      active = false;
    };
  }, [location, destination, enabled]);

  if (loadingLocation) {
    return (
      <div className="lab-technician-tracking-message">
        <RefreshCw size={17} className="lab-spin" />
        A verificar a localização do técnico...
      </div>
    );
  }

  if (locationError) {
    return (
      <div className="lab-technician-tracking-message error">
        <MapPin size={17} />
        {locationError}
      </div>
    );
  }

  if (!enabled || !location) {
    return (
      <div className="lab-technician-tracking-message">
        <span className="lab-tracking-dot waiting" />
        <span>
          A localização do técnico ainda não está disponível.
          Quando a partilha GPS for iniciada, poderás acompanhar
          a deslocação nesta área.
        </span>
      </div>
    );
  }

  const latitude = Number(location.latitude);
  const longitude = Number(location.longitude);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    return (
      <div className="lab-technician-tracking-message">
        <MapPin size={17} />
        A aguardar uma posição GPS válida do técnico.
      </div>
    );
  }

  const capturedAt = timeLabel(location.capturedAt);

  const isRecent = location.capturedAt
    ? Date.now() - new Date(location.capturedAt).getTime() < 30000
    : false;

  const hasDestination =
    destination &&
    Number.isFinite(Number(destination.latitude)) &&
    Number.isFinite(Number(destination.longitude));

  const elapsedSeconds = lastRouteRef.current
    ? Math.max(
        0,
        (clockNow - lastRouteRef.current.calculatedAt) / 1000
      )
    : 0;

  const remainingSeconds =
    routeDuration !== null
      ? Math.max(0, routeDuration - elapsedSeconds)
      : null;

  const arrivalTime =
    remainingSeconds !== null
      ? getArrivalTime(remainingSeconds)
      : "A calcular";

  return (
    <section className="lab-technician-tracking">
      <div className="lab-technician-tracking-header">
        <div className="lab-technician-title">
          <div className="lab-technician-title-icon">
            <Navigation size={19} />
          </div>

          <div>
            <strong>Localização do técnico</strong>
            <span>
              Acompanha a deslocação até ao teu endereço.
            </span>
          </div>
        </div>

        <span className={`lab-tracking-live ${isRecent ? "" : "stale"}`}>
          <span className="lab-tracking-dot" />
          {isRecent ? "ACTIVO" : "ACTUALIZAÇÃO ANTIGA"}
        </span>
      </div>

      {/* PAINEL DE TEMPO DE CHEGADA */}

      <div className="lab-eta-panel">
        <div className="lab-eta-main">
          <div className="lab-eta-icon">
            <Timer size={22} />
          </div>

          <div>
            <span className="lab-eta-label">
              Tempo estimado de chegada
            </span>

            <strong className="lab-eta-time">
              {remainingSeconds !== null
                ? formatDuration(remainingSeconds)
                : routeLoading
                  ? "A calcular..."
                  : "Indisponível"
              }
            </strong>

            <small className="lab-eta-arrival">
              {remainingSeconds !== null
                ? `Chegada prevista às ${arrivalTime}`
                : hasDestination
                  ? "A calcular o percurso rodoviário"
                  : "A aguardar localização do destino"
              }
            </small>
          </div>
        </div>

        <div className="lab-eta-divider" />

        <div className="lab-eta-distance">
          <Route size={19} />

          <div>
            <span>Distância restante</span>
            <strong>
              {routeDistance !== null
                ? formatDistance(routeDistance)
                : "—"
              }
            </strong>
          </div>
        </div>

        {routeLoading && (
          <div className="lab-eta-status">
            <RefreshCw size={14} className="lab-spin" />
            A actualizar o percurso...
          </div>
        )}

        {routeError && (
          <div className="lab-eta-error">
            {routeError}
          </div>
        )}

        {!hasDestination && (
          <div className="lab-eta-status">
            A previsão ficará disponível quando o paciente
            autorizar a partilha da localização.
          </div>
        )}
      </div>

      <div className="lab-technician-map-wrapper">
        <MapContainer
          center={[latitude, longitude]}
          zoom={15}
          zoomControl={false}
          scrollWheelZoom={true}
          className="lab-technician-map"
        >
          <TileLayer
            attribution='&copy; OpenStreetMap contributors'
            url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
          />

          <TechnicianMapUpdater
            latitude={latitude}
            longitude={longitude}
          />

          {/* PERCURSO RODOVIÁRIO */}

          {routeCoordinates.length > 1 && (
            <Polyline
              positions={routeCoordinates}
              pathOptions={{
                color: "#0878c9",
                weight: 5,
                opacity: 0.85,
                lineCap: "round",
                lineJoin: "round"
              }}
            />
          )}

          {/* DESTINO DO PACIENTE */}

          {hasDestination && (
            <CircleMarker
              center={[
                Number(destination.latitude),
                Number(destination.longitude)
              ]}
              radius={10}
              pathOptions={{
                color: "#ffffff",
                weight: 3,
                fillColor: "#16a36a",
                fillOpacity: 1
              }}
            >
              <Popup>
                <div className="lab-map-popup">
                  <strong>Destino da recolha</strong>
                  <span>Localização do paciente</span>
                </div>
              </Popup>
            </CircleMarker>
          )}

          {/* PRECISÃO GPS DO TÉCNICO */}

          <CircleMarker
            center={[latitude, longitude]}
            radius={25}
            pathOptions={{
              color: "#1689df",
              weight: 1,
              fillColor: "#1689df",
              fillOpacity: 0.13
            }}
          />

          {/* POSIÇÃO DO TÉCNICO */}

          <CircleMarker
            center={[latitude, longitude]}
            radius={11}
            pathOptions={{
              color: "#ffffff",
              weight: 4,
              fillColor: "#0878c9",
              fillOpacity: 1
            }}
          >
            <Popup>
              <div className="lab-map-popup">
                <strong>ALDAIR ONE · Tele Saúde</strong>
                <span>Técnico de laboratório</span>
                <small>Última posição: {capturedAt}</small>
              </div>
            </Popup>
          </CircleMarker>
        </MapContainer>

        <div className="lab-map-brand">
          <span className="lab-map-brand-symbol">
            <Activity size={16} />
          </span>

          <span>
            <strong>ALDAIR ONE</strong>
            <small>TELE SAÚDE</small>
          </span>
        </div>

        <div className="lab-map-location-card">
          <span className="lab-map-location-icon">
            <Navigation size={17} />
          </span>

          <span>
            <strong>Técnico de laboratório</strong>
            <small>
              {isRecent
                ? "Localização actualizada"
                : "A aguardar nova actualização"}
            </small>
          </span>
        </div>
      </div>

      <div className="lab-technician-tracking-footer">
        <span>
          <Clock3 size={14} />
          Última actualização: {capturedAt}
        </span>

        {Number.isFinite(Number(location.accuracy)) && (
          <span>
            Precisão GPS: ±
            {Math.round(Number(location.accuracy))} m
          </span>
        )}
      </div>

      <div className="lab-tracking-security">
        <ShieldCheck size={15} />
        Localização partilhada de forma autorizada para este pedido.
      </div>
    </section>
  );
}

// ==========================================
// COMPONENTE PRINCIPAL
// ==========================================

function HealthLaboratory() {
  const [exams, setExams] = useState([]);
  const [requests, setRequests] = useState([]);
  const [selected, setSelected] = useState([]);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Todas");

  const [serviceMode, setServiceMode] = useState("home_collection");
  const [requestedDate, setRequestedDate] = useState("");
  const [requestedPeriod, setRequestedPeriod] = useState("08-10");

  const [address, setAddress] = useState({
    province: "Luanda",
    municipality: "",
    neighborhood: "",
    street: "",
    reference: ""
  });

  const [contactPhone, setContactPhone] = useState("");
  const [patientNote, setPatientNote] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [acceptingQuote, setAcceptingQuote] = useState(null);
  const [downloadingId, setDownloadingId] = useState("");

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "Africa/Luanda"
  });

  // ==========================================
  // CARREGAR CATÁLOGO E PEDIDOS
  // ==========================================

  const loadData = async () => {
    setLoading(true);
    setError("");

    try {
      const [examData, requestData] = await Promise.all([
        healthLaboratoryAPI.getExams(),
        healthLaboratoryAPI.getMyRequests()
      ]);

      setExams(examData.exams || []);
      setRequests(requestData.requests || []);
    } catch (err) {
      setError(
        err.message || "Não foi possível carregar o laboratório."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // ==========================================
  // CATÁLOGO
  // ==========================================

  const categories = useMemo(() => {
    return [
      "Todas",
      ...new Set(
        exams.map(exam => exam.category).filter(Boolean)
      )
    ];
  }, [exams]);

  const filteredExams = useMemo(() => {
    return exams.filter(exam => {
      const matchesCategory =
        category === "Todas" || exam.category === category;

      const term = search.trim().toLocaleLowerCase("pt");

      const matchesSearch =
        !term ||
        exam.name?.toLocaleLowerCase("pt").includes(term) ||
        exam.description?.toLocaleLowerCase("pt").includes(term);

      return matchesCategory && matchesSearch;
    });
  }, [exams, category, search]);

  const chosenExams = exams.filter(exam =>
    selected.includes(String(exam.id))
  );

  const fixedTotal = chosenExams.reduce((sum, exam) => {
    return sum + (
      exam.pricingType === "fixed"
        ? Number(exam.price || 0)
        : 0
    );
  }, 0);

  const hasQuote = chosenExams.some(
    exam => exam.pricingType === "quote"
  );

  const toggleExam = id => {
    setSelected(current =>
      current.includes(String(id))
        ? current.filter(item => item !== String(id))
        : [...current, String(id)]
    );
  };

  // ==========================================
  // MORADA
  // ==========================================

  const updateAddress = (field, value) => {
    setAddress(current => ({
      ...current,
      [field]: value
    }));
  };

  // ==========================================
  // CRIAR PEDIDO
  // ==========================================

  const submitRequest = async event => {
    event.preventDefault();

    setError("");
    setNotice("");

    if (!selected.length) {
      setError("Seleciona pelo menos um exame.");
      return;
    }

    if (!requestedDate || !requestedPeriod || !contactPhone.trim()) {
      setError("Preenche a data, o período e o contacto telefónico.");
      return;
    }

    if (requestedDate < today) {
      setError("A data pretendida não pode estar no passado.");
      return;
    }

    if (
      serviceMode === "home_collection" &&
      (!address.municipality.trim() ||
        !address.neighborhood.trim())
    ) {
      setError(
        "Para recolha ao domicílio, indica o município e o bairro."
      );
      return;
    }

    setSubmitting(true);

    try {
      const result = await healthLaboratoryAPI.createRequest({
        examIds: selected,
        serviceMode,
        requestedDate,
        requestedPeriod,
        address:
          serviceMode === "home_collection"
            ? address
            : {},
        contactPhone: contactPhone.trim(),
        patientNote: patientNote.trim()
      });

      setNotice(
        result.message || "Pedido enviado com sucesso."
      );

      setSelected([]);
      setPatientNote("");

      await loadData();
    } catch (err) {
      setError(
        err.message || "Não foi possível enviar o pedido."
      );
    } finally {
      setSubmitting(false);
    }
  };

  // ==========================================
  // ACEITAR ORÇAMENTO
  // ==========================================

  const acceptQuote = async requestId => {
    setError("");
    setNotice("");
    setAcceptingQuote(requestId);

    try {
      const result =
        await healthLaboratoryAPI.acceptQuote(requestId);

      setNotice(
        result.message || "Orçamento aceite com sucesso."
      );

      await loadData();
    } catch (err) {
      setError(
        err.message || "Não foi possível aceitar o orçamento."
      );
    } finally {
      setAcceptingQuote(null);
    }
  };

  // ==========================================
  // DESCARREGAR RESULTADO PUBLICADO
  // ==========================================

  const downloadResult = async (requestId, file) => {
    const fileId = file.id || file._id;

    if (!requestId || !fileId) {
      setError("Não foi possível identificar o documento.");
      return;
    }

    setError("");
    setNotice("");
    setDownloadingId(String(fileId));

    try {
      const result =
        await healthLaboratoryAPI.getResultDownload(
          requestId,
          fileId
        );

      if (!result?.url) {
        throw new Error(
          "O link seguro do documento não está disponível."
        );
      }

      const link = document.createElement("a");
      link.href = result.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.download =
        file.originalName || "resultado-laboratorial";

      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      setError(
        err.message || "Não foi possível abrir o resultado."
      );
    } finally {
      setDownloadingId("");
    }
  };

  // ==========================================
  // CARREGAMENTO
  // ==========================================

  if (loading) {
    return (
      <div className="lab-loading">
        <RefreshCw className="lab-spin" />
        A carregar o laboratório...
      </div>
    );
  }

  // ==========================================
  // INTERFACE
  // ==========================================

  return (
    <div className="lab-page">
      <section className="lab-hero">
        <div className="lab-hero-icon">
          <FlaskConical size={28} />
        </div>

        <div>
          <span className="lab-eyebrow">
            ALDAIR ONE · TELE SAÚDE
          </span>

          <h2>Laboratório de Análises</h2>

          <p>
            Solicita os teus exames, escolhe onde pretendes
            realizar a recolha e acompanha cada etapa até
            à disponibilização dos resultados.
          </p>
        </div>
      </section>

      {error && (
        <div className="lab-alert error" role="alert">
          {error}
        </div>
      )}

      {notice && (
        <div className="lab-alert success" role="status">
          <CheckCircle2 size={18} />
          {notice}
        </div>
      )}

      {/* CATÁLOGO */}

      <section className="lab-section">
        <div className="lab-section-heading">
          <div>
            <span className="lab-eyebrow">CATÁLOGO</span>
            <h3>Escolhe os teus exames</h3>
          </div>

          <span className="lab-count">
            {exams.length} exames disponíveis
          </span>
        </div>

        <div className="lab-filters">
          <label className="lab-search">
            <Search size={17} />

            <input
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Pesquisar exame..."
            />
          </label>

          <select
            value={category}
            onChange={event => setCategory(event.target.value)}
            aria-label="Filtrar por categoria"
          >
            {categories.map(item => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        {filteredExams.length === 0 ? (
          <div className="lab-empty">
            <FlaskConical size={26} />
            <p>Não encontrámos exames com esses critérios.</p>
          </div>
        ) : (
          <div className="lab-exam-grid">
            {filteredExams.map(exam => {
              const active = selected.includes(String(exam.id));

              return (
                <button
                  type="button"
                  key={exam.id}
                  className={`lab-exam-card ${
                    active ? "selected" : ""
                  }`}
                  onClick={() => toggleExam(exam.id)}
                  aria-pressed={active}
                >
                  <span className="lab-exam-check">
                    {active
                      ? <CheckCircle2 size={19} />
                      : <FlaskConical size={19} />
                    }
                  </span>

                  <span className="lab-exam-category">
                    {exam.category || "Geral"}
                  </span>

                  <strong>{exam.name}</strong>

                  {exam.description && (
                    <span className="lab-exam-description">
                      {exam.description}
                    </span>
                  )}

                  <span className="lab-exam-price">
                    {exam.pricingType === "fixed"
                      ? money(exam.price)
                      : "Preço sob orçamento"
                    }
                  </span>

                  {exam.preparationInstructions && (
                    <span className="lab-preparation">
                      Preparação: {exam.preparationInstructions}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* NOVO PEDIDO */}

      <form
        className="lab-section lab-request-form"
        onSubmit={submitRequest}
      >
        <div className="lab-section-heading">
          <div>
            <span className="lab-eyebrow">NOVO PEDIDO</span>
            <h3>Como pretendes realizar os exames?</h3>
          </div>

          <ShoppingBag size={22} />
        </div>

        <div className="lab-mode-grid">
          <button
            type="button"
            className={`lab-mode-card ${
              serviceMode === "home_collection" ? "active" : ""
            }`}
            onClick={() => setServiceMode("home_collection")}
          >
            <Home size={22} />
            <strong>Recolha ao domicílio</strong>
            <span>
              Um técnico desloca-se até à tua morada.
            </span>
          </button>

          <button
            type="button"
            className={`lab-mode-card ${
              serviceMode === "laboratory_visit" ? "active" : ""
            }`}
            onClick={() => setServiceMode("laboratory_visit")}
          >
            <MapPin size={22} />
            <strong>Visitar o laboratório</strong>
            <span>
              Deslocas-te às instalações do laboratório.
            </span>
          </button>
        </div>

        <div className="lab-form-grid">
          <label>
            Data pretendida

            <input
              type="date"
              min={today}
              value={requestedDate}
              onChange={event =>
                setRequestedDate(event.target.value)
              }
              required
            />
          </label>

          <label>
            Período

            <select
              value={requestedPeriod}
              onChange={event =>
                setRequestedPeriod(event.target.value)
              }
            >
              {PERIODS.map(period => (
                <option
                  key={period.value}
                  value={period.value}
                >
                  {period.label}
                </option>
              ))}
            </select>
          </label>

          <label>
            Telefone de contacto

            <input
              type="tel"
              value={contactPhone}
              onChange={event =>
                setContactPhone(event.target.value)
              }
              placeholder="Ex.: 9XXXXXXXX"
              required
            />
          </label>
        </div>

        {serviceMode === "home_collection" && (
          <div className="lab-address-block">
            <h4>
              <MapPin size={17} />
              Endereço para recolha
            </h4>

            <div className="lab-form-grid">
              <label>
                Província

                <input
                  value={address.province}
                  onChange={event =>
                    updateAddress("province", event.target.value)
                  }
                  required
                />
              </label>

              <label>
                Município

                <input
                  value={address.municipality}
                  onChange={event =>
                    updateAddress("municipality", event.target.value)
                  }
                  required
                />
              </label>

              <label>
                Bairro

                <input
                  value={address.neighborhood}
                  onChange={event =>
                    updateAddress("neighborhood", event.target.value)
                  }
                  required
                />
              </label>

              <label>
                Rua / Avenida

                <input
                  value={address.street}
                  onChange={event =>
                    updateAddress("street", event.target.value)
                  }
                />
              </label>

              <label className="lab-full">
                Ponto de referência

                <input
                  value={address.reference}
                  onChange={event =>
                    updateAddress("reference", event.target.value)
                  }
                  placeholder="Indica um local próximo."
                />
              </label>
            </div>
          </div>
        )}

        <label className="lab-note-label">
          Observações (opcional)

          <textarea
            value={patientNote}
            onChange={event =>
              setPatientNote(event.target.value)
            }
            rows={3}
            maxLength={1000}
            placeholder="Informações importantes para a equipa do laboratório."
          />
        </label>

        <div className="lab-submit-row">
          <div className="lab-total">
            <span>
              {selected.length} exame(s) selecionado(s)
            </span>

            <strong>
              {hasQuote
                ? `${money(fixedTotal)} + orçamento`
                : money(fixedTotal)
              }
            </strong>

            <small>
              {hasQuote
                ? "Os exames especiais terão orçamento enviado para aprovação."
                : "A confirmação final será feita pela equipa."
              }
            </small>
          </div>

          <button
            type="submit"
            className="lab-primary-button"
            disabled={submitting || !selected.length}
          >
            {submitting ? "A enviar..." : "Enviar pedido"}
          </button>
        </div>
      </form>

      {/* PEDIDOS DO PACIENTE */}

      <section className="lab-section">
        <div className="lab-section-heading">
          <div>
            <span className="lab-eyebrow">ACOMPANHAMENTO</span>
            <h3>Os meus pedidos</h3>
          </div>

          <button
            type="button"
            className="lab-refresh"
            onClick={loadData}
            aria-label="Atualizar pedidos"
          >
            <RefreshCw size={17} />
          </button>
        </div>

        {requests.length === 0 ? (
          <div className="lab-empty">
            <Activity size={26} />
            <p>Ainda não tens pedidos laboratoriais.</p>
            <span>
              Quando enviares o teu primeiro pedido,
              poderás acompanhar o estado aqui.
            </span>
          </div>
        ) : (
          <div className="lab-request-list">
            {requests.map(request => {
              const requestId = request.id || request._id;

              const approvedFiles = (
                request.resultFiles || []
              ).filter(
                file => file.validationStatus === "approved"
              );

              const gpsActiveStatuses = [
                "technician_assigned",
                "on_the_way"
              ];

              return (
                <article
                  className="lab-request-card"
                  key={requestId}
                >
                  <div className="lab-request-top">
                    <div>
                      <strong>
                        Pedido #{String(requestId).slice(-7).toUpperCase()}
                      </strong>

                      <span>{dateLabel(request.createdAt)}</span>
                    </div>

                    <span className={`lab-status status-${request.status}`}>
                      {STATUS_LABELS[request.status] || request.status}
                    </span>
                  </div>

                  <div className="lab-request-exams">
                    {(request.exams || []).map((exam, index) => (
                      <span key={`${exam.exam || exam.name}-${index}`}>
                        {exam.name}
                      </span>
                    ))}
                  </div>

                  <div className="lab-request-meta">
                    <span>
                      <CalendarDays size={15} />

                      {dateLabel(
                        request.confirmedDate || request.requestedDate
                      )}

                      {" · "}

                      {request.confirmedPeriod || request.requestedPeriod}
                    </span>

                    <span>
                      {request.serviceMode === "home_collection"
                        ? "Recolha ao domicílio"
                        : "Visita ao laboratório"
                      }
                    </span>
                  </div>

                  {request.serviceMode === "home_collection" &&
                    gpsActiveStatuses.includes(request.status) && (
                      <PatientLocationShare
                        requestId={requestId}
                      />
                    )}

                  {request.serviceMode === "home_collection" &&
                    gpsActiveStatuses.includes(request.status) && (
                      <TechnicianLiveMap
                        requestId={requestId}
                      />
                    )}

                  {request.totalAmount != null && (
                    <div className="lab-request-total">
                      Total: <strong>{money(request.totalAmount)}</strong>
                    </div>
                  )}

                  {request.status === "quote_sent" && (
                    <div className="lab-quote-box">
                      <p>
                        O orçamento dos exames especiais está disponível.
                        Total proposto:{" "}
                        <strong>{money(request.totalAmount)}</strong>
                      </p>

                      {request.quoteMessage && (
                        <span>{request.quoteMessage}</span>
                      )}

                      <button
                        type="button"
                        className="lab-primary-button"
                        disabled={acceptingQuote === requestId}
                        onClick={() => acceptQuote(requestId)}
                      >
                        {acceptingQuote === requestId
                          ? "A processar..."
                          : "Aceitar orçamento"
                        }
                      </button>
                    </div>
                  )}

                  {request.status === "results_available" && (
                    <div className="lab-patient-results">
                      <div className="lab-patient-results-heading">
                        <CheckCircle2 size={19} />
                        <strong>
                          Os teus resultados estão disponíveis
                        </strong>
                      </div>

                      <p>
                        Os documentos abaixo foram validados
                        pela equipa responsável.
                      </p>

                      {approvedFiles.length === 0 ? (
                        <span>
                          Não existem documentos disponíveis neste momento.
                        </span>
                      ) : (
                        approvedFiles.map(file => {
                          const fileId = file.id || file._id;

                          return (
                            <button
                              type="button"
                              key={fileId}
                              disabled={
                                downloadingId === String(fileId)
                              }
                              onClick={() =>
                                downloadResult(requestId, file)
                              }
                            >
                              <FileText size={17} />

                              <span>
                                {file.originalName || "Resultado laboratorial"}
                              </span>

                              {downloadingId === String(fileId) ? (
                                <RefreshCw size={16} />
                              ) : (
                                <Download size={16} />
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}

                  {request.status === "processing" && (
                    <p className="lab-results-note">
                      As tuas análises estão em processamento.
                      Assim que os resultados forem validados,
                      ficarão disponíveis nesta área.
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default HealthLaboratory;
