import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Modal } from "./modal";
import { ProfileForm } from "./profile-form";
import { DateTimeForm } from "./date-time-form";
import { AppointmentSearch } from "./appointment-search";
import { getDoctors, getAppointments, bookAppointment, validateProfile } from "./api";
import { SearchRunner } from "./search-runner";

const PROFILES_KEY = "gorzdrav_profiles";
const IDLE: SearchState = { phase: "idle", message: "", candidate: null };

async function getProfiles(): Promise<Profile[]> {
    const result = await chrome.storage.local.get(PROFILES_KEY);
    if (!Array.isArray(result[PROFILES_KEY])) return [];
    return result[PROFILES_KEY].map((profile: Profile) => ({ ...profile, id: String(profile.id), lpu: String(profile.lpu) }));
}

async function saveProfiles(profiles: Profile[]): Promise<void> {
    await chrome.storage.local.set({ [PROFILES_KEY]: profiles });
}

export const App: React.FC<{ lpuId: string }> = ({ lpuId }) => {
    const [profiles, setProfiles] = useState<Profile[]>([]);
    const [isListModalOpen, setListModalOpen] = useState(false);
    const [isFormModalOpen, setFormModalOpen] = useState(false);
    const [editingProfile, setEditingProfile] = useState<Profile | null>(null);
    const [profileSaving, setProfileSaving] = useState(false);
    const [target, setTarget] = useState<AppointmentTarget | null>(null);
    const [doctors, setDoctors] = useState<Doctor[]>([]);
    const [doctorsLoading, setDoctorsLoading] = useState(false);
    const [doctorsError, setDoctorsError] = useState("");
    const [doctorRetry, setDoctorRetry] = useState(0);
    const [error, setError] = useState("");
    const [search, setSearch] = useState<SearchState>(IDLE);
    const [lastSelection, setLastSelection] = useState<AppointmentSelection | null>(null);
    const runner = useMemo(() => new SearchRunner({ getAppointments, bookAppointment, onUpdate: setSearch }), []);

    const loadProfiles = useCallback(async () => {
        try {
            const allProfiles = await getProfiles();
            setProfiles(allProfiles.filter(profile => profile.lpu === lpuId));
            setError("");
        } catch {
            setError("Не удалось прочитать сохранённые анкеты. Попробуйте перезагрузить страницу.");
        }
    }, [lpuId]);

    useEffect(() => {
        void loadProfiles();
        const handleStorage = (changes: { [key: string]: chrome.storage.StorageChange }, area: string) => {
            if (area === "local" && changes[PROFILES_KEY]) void loadProfiles();
        };
        chrome.storage.onChanged.addListener(handleStorage);
        return () => chrome.storage.onChanged.removeListener(handleStorage);
    }, [loadProfiles]);

    useEffect(() => {
        const open = (event: Event) => {
            const detail = (event as CustomEvent<AppointmentTarget>).detail;
            if (!detail || (!detail.doctorId && !detail.specialityId) || !runner.cancel()) return;
            setSearch(IDLE);
            setLastSelection(null);
            setDoctors([]);
            setDoctorsError("");
            setDoctorsLoading(!detail.doctorId);
            setTarget(detail);
        };
        document.addEventListener("openDateTimeModal", open);
        return () => document.removeEventListener("openDateTimeModal", open);
    }, [runner]);

    useEffect(() => () => runner.dispose(), [runner]);

    useEffect(() => {
        const controller = new AbortController();
        setDoctorsError("");
        if (!target) return;
        if (target.doctorId) {
            setDoctors([{ id: String(target.doctorId), name: target.doctorName || "Выбранный врач" }]);
            setDoctorsLoading(false);
        } else if (target.specialityId) {
            setDoctorsLoading(true);
            getDoctors(lpuId, target.specialityId, controller.signal)
                .then(result => { if (!controller.signal.aborted) setDoctors(result); })
                .catch(error => {
                    if (!controller.signal.aborted) setDoctorsError(error instanceof Error ? error.message : "Не удалось загрузить врачей.");
                })
                .finally(() => { if (!controller.signal.aborted) setDoctorsLoading(false); });
        }
        return () => controller.abort();
    }, [target, lpuId, doctorRetry]);

    const saveProfile = async (profileData: Omit<Profile, "id" | "lpu"> | Profile) => {
        const normalized = {
            ...profileData, lpu: lpuId,
            lastName: profileData.lastName.trim(), firstName: profileData.firstName.trim(),
            middleName: profileData.middleName.trim(), email: profileData.email.trim(), phone: profileData.phone.trim(),
        };
        const patientId = await validateProfile(normalized);
        const allProfiles = await getProfiles();
        const previousId = "id" in profileData ? profileData.id : null;
        const updated = allProfiles.filter(profile => !(profile.lpu === lpuId && (profile.id === previousId || profile.id === patientId)));
        updated.push({ ...normalized, id: patientId });
        await saveProfiles(updated);
        await loadProfiles();
        setFormModalOpen(false);
        setListModalOpen(true);
    };

    const handleSave = async (profileData: Omit<Profile, "id" | "lpu"> | Profile) => {
        setProfileSaving(true);
        try { await saveProfile(profileData); }
        finally { setProfileSaving(false); }
    };

    const handleDelete = async (profileId: string) => {
        if (!confirm("Удалить эту анкету?")) return;
        try {
            const allProfiles = await getProfiles();
            await saveProfiles(allProfiles.filter(profile => !(profile.id === profileId && profile.lpu === lpuId)));
            await loadProfiles();
        } catch {
            setError("Не удалось удалить анкету. Попробуйте ещё раз.");
        }
    };

    const closeSearch = () => {
        if (!runner.cancel()) return;
        setTarget(null);
        setSearch(IDLE);
    };

    const handleConfirm = (selection: AppointmentSelection) => {
        if (search.phase !== "idle") return;
        const profile = profiles.find(profile => profile.id === selection.profileId);
        const selected = new Set(selection.doctorIds);
        const selectedDoctors = doctors.filter(doctor => selected.has(doctor.id));
        const notBefore = new Date(`${selection.date}T${selection.time}`).getTime();
        if (!profile || !selectedDoctors.length || selectedDoctors.length !== selected.size || !Number.isFinite(notBefore)) return;
        setLastSelection(selection);
        runner.start({ lpuId, profile, doctors: selectedDoctors, notBefore });
    };

    return (
        <>
            <button id="gz-manager-btn" className="gz-profile-btn" onClick={() => setListModalOpen(true)}>Управление анкетами</button>
            {error && <div className="gz-storage-error" role="alert">{error}</div>}
            <Modal id="gz-list-modal" show={isListModalOpen} onClose={() => setListModalOpen(false)}>
                <h2>Анкеты этой поликлиники</h2>
                <div id="gz-profile-list">
                    {profiles.length === 0 ? <p>У вас пока нет анкет для этого ЛПУ.</p> : profiles.map(profile => (
                        <div key={profile.id} className="gz-profile-list-item">
                            <span>{profile.lastName} {profile.firstName}</span>
                            <div>
                                <button aria-label="Редактировать анкету" onClick={() => { setEditingProfile(profile); setListModalOpen(false); setFormModalOpen(true); }}>✏️</button>
                                <button aria-label="Удалить анкету" onClick={() => void handleDelete(profile.id)}>🗑️</button>
                            </div>
                        </div>
                    ))}
                </div>
                <div className="gz-form-buttons">
                    <button onClick={() => { setEditingProfile(null); setListModalOpen(false); setFormModalOpen(true); }}>Добавить анкету</button>
                    <button onClick={() => setListModalOpen(false)}>Закрыть</button>
                </div>
            </Modal>
            <Modal id="gz-form-modal" show={isFormModalOpen} onClose={() => { if (!profileSaving) setFormModalOpen(false); }}>
                <ProfileForm profile={editingProfile} onSave={handleSave} onCancel={() => setFormModalOpen(false)} />
            </Modal>
            <Modal id="gz-datetime-modal" show={target !== null} onClose={closeSearch}>
                {search.phase !== "idle" ? (
                    <AppointmentSearch state={search} onCancel={closeSearch} onBack={() => setSearch(IDLE)} />
                ) : (
                    <DateTimeForm onConfirm={handleConfirm} profiles={profiles} doctors={doctors}
                        multipleDoctors={!target?.doctorId} specialityName={target?.specialityName}
                        doctorsLoading={doctorsLoading} doctorsError={doctorsError}
                        onRetryDoctors={() => setDoctorRetry(value => value + 1)} initialSelection={lastSelection}
                        onCancel={closeSearch} onAddProfile={() => { closeSearch(); setEditingProfile(null); setFormModalOpen(true); }} />
                )}
            </Modal>
        </>
    );
};
