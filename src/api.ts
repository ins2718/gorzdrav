const API_BASE = "https://gorzdrav.spb.ru/_api/api/v2";

async function requestApi<T>(path: string, options: RequestInit = {}): Promise<T> {
    const timeout = AbortSignal.timeout(20000);
    const response = await fetch(`${API_BASE}${path}`, {
        ...options,
        signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
    });
    if (!response.ok) {
        throw new Error(`Ошибка сервера: HTTP ${response.status}`);
    }
    const data = await response.json();
    if (data.success !== true) {
        throw new Error(data.message || "Сервис вернул ошибку. Попробуйте позже.");
    }
    return data.result as T;
}

export async function validateProfile(profile: Omit<Profile, "id">): Promise<string> {
    const [year, month, day] = profile.birthDate.split("-");
    const params = new URLSearchParams({
        lpuId: profile.lpu,
        lastName: profile.lastName.trim(),
        firstName: profile.firstName.trim(),
        middleName: profile.middleName.trim(),
        birthdate: `${profile.birthDate}T00:00:00`,
        birthdateValue: `${day}.${month}.${year}`,
    });
    const id = await requestApi<string | number>(`/patient/search?${params}`);
    if ((typeof id !== "string" && typeof id !== "number") || String(id).length === 0) {
        throw new Error("Сервис не вернул ID пациента. Анкета не сохранена.");
    }
    return String(id);
}

export async function getDoctors(lpuId: string, specialityId: string, signal: AbortSignal): Promise<Doctor[]> {
    const result = await requestApi<Array<{ id: string | number; name: string }>>(
        `/schedule/lpu/${encodeURIComponent(lpuId)}/speciality/${encodeURIComponent(specialityId)}/doctors`,
        { signal },
    );
    if (!Array.isArray(result)) throw new Error("Сервис вернул неверный список врачей.");
    const doctors = new Map<string, Doctor>();
    for (const doctor of result) {
        if (doctor.id == null) continue;
        const id = String(doctor.id);
        doctors.set(id, { id, name: doctor.name || `Врач ${id}` });
    }
    return [...doctors.values()];
}

export async function getAppointments(lpuId: string, doctorId: string, signal: AbortSignal): Promise<AppointmentSlot[]> {
    const result = await requestApi<AppointmentSlot[]>(
        `/schedule/lpu/${encodeURIComponent(lpuId)}/doctor/${encodeURIComponent(doctorId)}/appointments`,
        { signal },
    );
    if (!Array.isArray(result)) throw new Error("Сервис вернул неверный список талонов.");
    return result;
}

export async function bookAppointment(lpuId: string, profile: Profile, appointment: AppointmentSlot): Promise<BookingResult> {
    // После отправки POST отмена или повтор запроса может привести к двойной записи.
    try {
        const response = await fetch(`${API_BASE}/appointment/create`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(30000),
            body: JSON.stringify({
                lpuId,
                patientId: profile.id,
                appointmentId: appointment.id,
                recipientEmail: profile.email,
                patientLastName: profile.lastName,
                patientFirstName: profile.firstName,
                patientMiddleName: profile.middleName,
                patientBirthdate: `${profile.birthDate}T00:00:00`,
                room: appointment.room,
                num: appointment.number == null ? null : String(appointment.number),
                address: appointment.address,
                visitDate: appointment.visitStart,
                esiaId: null,
                referralId: null,
                ipmpiCardId: null,
            }),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (data.success === true) {
            return { status: "success", message: data.message || "Запись успешно оформлена." };
        }
        if (data.success === false) {
            return { status: "rejected", message: data.message || "Сервис отклонил запись. Вы можете повторить поиск." };
        }
        throw new Error("Неизвестный ответ сервиса");
    } catch {
        return {
            status: "unknown",
            message: "Не удалось получить результат записи. Проверьте «Предстоящие посещения» на сайте перед повторной попыткой: запись могла пройти.",
        };
    }
}
