import React from "react";

type AppointmentSearchProps = {
    state: SearchState;
    onCancel: () => void;
    onBack: () => void;
};

export const AppointmentSearch: React.FC<AppointmentSearchProps> = ({ state, onCancel, onBack }) => {
    const busy = state.phase === "booking";
    const finished = state.phase === "success" || state.phase === "error";
    return (
        <div className="gz-profile-form" aria-live="polite">
            <h2>{state.phase === "success" ? "Запись оформлена" : state.phase === "error" ? "Результат записи" : busy ? "Оформление записи" : "Поиск талона"}</h2>
            <p role={state.phase === "error" ? "alert" : "status"}>{state.message}</p>
            {state.candidate && <div className="gz-notice">
                <p>Врач: {state.candidate.doctor.name}</p>
                <p>Время: {new Date(state.candidate.appointment.visitStart).toLocaleString("ru-RU")}</p>
                <p>Адрес: {state.candidate.appointment.address}. Кабинет: {state.candidate.appointment.room}.</p>
            </div>}
            <div className="gz-form-buttons">
                {state.phase === "error" && <button type="button" onClick={onBack}>Вернуться к условиям</button>}
                <button type="button" disabled={busy} onClick={onCancel}>{busy ? "Дождитесь результата…" : finished ? "Закрыть" : "Остановить поиск"}</button>
            </div>
        </div>
    );
};
