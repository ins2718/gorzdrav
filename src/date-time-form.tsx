import React, { useState, useEffect } from "react";

type DateTimeFormProps = {
    onConfirm: (data: AppointmentSelection) => void;
    onCancel: () => void;
    onAddProfile: () => void;
    profiles: Profile[];
    doctors: Doctor[];
    multipleDoctors: boolean;
    specialityName?: string;
    doctorsLoading: boolean;
    doctorsError: string;
    onRetryDoctors: () => void;
    initialSelection: AppointmentSelection | null;
};

export const DateTimeForm: React.FC<DateTimeFormProps> = ({
    onConfirm, onCancel, onAddProfile, profiles, doctors, multipleDoctors, specialityName,
    doctorsLoading, doctorsError, onRetryDoctors, initialSelection,
}) => {
    const [date, setDate] = useState(initialSelection?.date || "");
    const [time, setTime] = useState(initialSelection?.time || "00:00");
    const [profileId, setProfileId] = useState(initialSelection?.profileId || profiles[0]?.id || "");
    const [doctorIds, setDoctorIds] = useState<string[]>([]);
    const [error, setError] = useState("");

    useEffect(() => {
        setDoctorIds(initialSelection ? initialSelection.doctorIds.filter(id => doctors.some(doctor => doctor.id === id)) : doctors.map(doctor => doctor.id));
    }, [doctors, initialSelection]);

    useEffect(() => {
        if (!profiles.some(profile => profile.id === profileId)) setProfileId(profiles[0]?.id || "");
    }, [profiles, profileId]);

    const handleSubmit = (event: React.FormEvent) => {
        event.preventDefault();
        if (doctorsLoading || doctorsError) return;
        if (!doctorIds.length) { setError("Выберите хотя бы одного врача."); return; }
        if (!profiles.some(profile => profile.id === profileId)) { setError("Выберите анкету для записи."); return; }
        if (!date || !time || !Number.isFinite(new Date(`${date}T${time}`).getTime())) { setError("Укажите дату и время начала поиска."); return; }
        onConfirm({ date, time, profileId, doctorIds });
    };

    return (
        <form onSubmit={handleSubmit} className="gz-profile-form">
            <h2>{multipleDoctors ? "Запись к выбранным врачам" : "Запись к врачу"}</h2>
            {specialityName && <p className="gz-hint">{specialityName}</p>}
            <fieldset className="gz-doctor-picker">
                <legend>{multipleDoctors ? `Врачи: выбрано ${doctorIds.length} из ${doctors.length}` : "Врач"}</legend>
                {doctorsLoading ? <p role="status">Загружаем список врачей…</p> : doctorsError ? (
                    <div role="alert"><p>{doctorsError}</p><button type="button" onClick={onRetryDoctors}>Повторить загрузку</button></div>
                ) : doctors.length === 0 ? <p>В этой специализации нет доступных для поиска врачей.</p> : (
                    <>
                        {multipleDoctors && <div className="gz-doctor-actions">
                            <button type="button" onClick={() => setDoctorIds(doctors.map(doctor => doctor.id))}>Выбрать всех</button>
                            <button type="button" onClick={() => setDoctorIds([])}>Снять выбор</button>
                        </div>}
                        <div className="gz-doctor-list">
                            {doctors.map(doctor => <label key={doctor.id} className="gz-doctor-option">
                                {multipleDoctors && <input type="checkbox" checked={doctorIds.includes(doctor.id)} onChange={event => {
                                    setDoctorIds(ids => event.target.checked ? [...ids, doctor.id] : ids.filter(id => id !== doctor.id));
                                    setError("");
                                }} />}
                                <span>{doctor.name}</span>
                            </label>)}
                        </div>
                    </>
                )}
            </fieldset>
            {profiles.length ? <label>Анкета пациента
                <select value={profileId} onChange={event => setProfileId(event.target.value)} required>
                    {profiles.map(profile => <option key={profile.id} value={profile.id}>{profile.lastName} {profile.firstName} {profile.middleName}</option>)}
                </select>
            </label> : <div className="gz-notice"><p>Сначала добавьте анкету пациента для этой поликлиники.</p><button type="button" onClick={onAddProfile}>Добавить анкету</button></div>}
            <label>Искать талоны начиная с даты
                <input type="date" value={date} onChange={event => setDate(event.target.value)} required />
            </label>
            <label>Не раньше времени
                <input type="time" value={time} onChange={event => setTime(event.target.value)} required />
            </label>
            <p className="gz-hint">Автоматически запишем на самый ранний найденный талон у отмеченных врачей. Поиск начинается с указанной даты и времени, включая следующие дни.</p>
            {error && <p className="gz-error" role="alert">{error}</p>}
            <div className="gz-form-buttons">
                <button type="submit" disabled={doctorsLoading || !!doctorsError || !doctorIds.length || !profiles.length}>Начать поиск и запись</button>
                <button type="button" onClick={onCancel}>Отмена</button>
            </div>
        </form>
    );
};
