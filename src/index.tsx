import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./app";
import { parseRouteHash } from "./route";
import "./styles.css";

let root: ReactDOM.Root | null = null;
let lastRoute = "";
let scheduled = false;

function openTarget(event: MouseEvent, target: AppointmentTarget) {
    event.preventDefault();
    event.stopPropagation();
    document.dispatchEvent(new CustomEvent("openDateTimeModal", { detail: target }));
}

function makeButton(label: string, target: AppointmentTarget): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.className = "gz-appointment-btn";
    button.addEventListener("click", event => openTarget(event, target));
    return button;
}

function renderAppointmentButtons(route: ScheduleRoute) {
    if (!route.lpu) return;
    document.querySelectorAll<HTMLElement>(".service-speciality[data-speciality-id]").forEach(element => {
        if (element.querySelector(".gz-appointment-btn")) return;
        const specialityId = element.dataset.specialityId;
        if (!specialityId) return;
        const specialityName = element.dataset.specialityName
            || element.querySelector(".service-speciality__title")?.textContent?.trim();
        element.appendChild(makeButton("Выбрать врачей для записи", { specialityId, specialityName }));
    });
    document.querySelectorAll<HTMLElement>(".service-doctor[data-doctor-id]").forEach(element => {
        const buttons = element.querySelector(".service-doctor-top__buttons");
        if (!buttons || buttons.querySelector(".gz-appointment-btn")) return;
        const doctorId = element.dataset.doctorId;
        if (!doctorId) return;
        const doctorName = element.dataset.doctorName
            || element.querySelector(".service-doctor__title, .service-doctor__name, .service-doctor-top__name")?.textContent?.trim();
        buttons.appendChild(makeButton("Запись", { doctorId, doctorName }));
    });
    // На шаге выбора врача специализации уже скрыты, поэтому дублируем вход над списком.
    const firstDoctor = document.querySelector(".service-doctor[data-doctor-id]");
    if (route.speciality && firstDoctor?.parentElement) {
        let toolbar = document.getElementById("gz-speciality-toolbar");
        if (!toolbar) {
            toolbar = document.createElement("div");
            toolbar.id = "gz-speciality-toolbar";
            toolbar.className = "gz-speciality-toolbar";
            firstDoctor.parentElement.insertBefore(toolbar, firstDoctor);
        }
        if (toolbar.dataset.specialityId !== route.speciality) {
            toolbar.dataset.specialityId = route.speciality;
            toolbar.replaceChildren(makeButton("Запись к выбранным врачам", { specialityId: route.speciality }));
        }
    } else {
        document.getElementById("gz-speciality-toolbar")?.remove();
    }
}

function render() {
    scheduled = false;
    const rootElement = document.getElementById("gorzdrav-helper-root");
    if (!rootElement) return;
    if (!root) root = ReactDOM.createRoot(rootElement);
    const route = parseRouteHash(window.location.hash);
    const visible = window.location.pathname.replace(/\/$/, "") === "/service-free-schedule" && !!route.lpu;
    const routeKey = visible ? `${route.lpu}:${route.speciality || ""}` : "";
    // Обычные изменения DOM сайта не должны заново рендерить приложение.
    if (lastRoute !== routeKey) {
        lastRoute = routeKey;
        root.render(<React.StrictMode>{visible ? <App key={routeKey} lpuId={route.lpu!} /> : null}</React.StrictMode>);
    }
    if (visible) renderAppointmentButtons(route);
}

function scheduleRender() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(render);
}

export function initReactApp() {
    render();
    window.addEventListener("hashchange", scheduleRender);
    window.addEventListener("popstate", scheduleRender);
    new MutationObserver(records => {
        const appRoot = document.getElementById("gorzdrav-helper-root");
        const outsideApp = records.some(record => {
            if (appRoot?.contains(record.target)) return false;
            const changed = [...Array.from(record.addedNodes), ...Array.from(record.removedNodes)];
            return changed.some(node => !(node instanceof Element && (node.matches(".gz-appointment-btn, #gz-speciality-toolbar") || node.closest("#gz-speciality-toolbar"))));
        });
        if (outsideApp) scheduleRender();
    }).observe(document.body, { childList: true, subtree: true });
}
