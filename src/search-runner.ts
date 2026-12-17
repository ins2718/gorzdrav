interface SearchOptions {
    lpuId: string;
    doctors: Doctor[];
    profile: Profile;
    notBefore: number;
}

interface SearchDependencies {
    getAppointments: (lpuId: string, doctorId: string, signal: AbortSignal) => Promise<AppointmentSlot[]>;
    bookAppointment: (lpuId: string, profile: Profile, appointment: AppointmentSlot) => Promise<BookingResult>;
    onUpdate: (state: SearchState) => void;
    intervalMs?: number;
}

export class SearchRunner {
    private controller: AbortController | null = null;
    private timer: ReturnType<typeof setTimeout> | null = null;
    private booking = false;

    constructor(private readonly dependencies: SearchDependencies) {}

    get isBooking(): boolean {
        return this.booking;
    }

    cancel(): boolean {
        if (this.booking) return false;
        this.dispose();
        return true;
    }

    dispose(): void {
        this.controller?.abort();
        this.controller = null;
        if (this.timer !== null) clearTimeout(this.timer);
        this.timer = null;
    }

    start(options: SearchOptions): void {
        if (this.booking) return;
        this.dispose();
        const controller = new AbortController();
        this.controller = controller;
        const active = () => this.controller === controller && !controller.signal.aborted;
        const intervalMs = this.dependencies.intervalMs ?? 10000;

        const search = async () => {
            if (!active()) return;
            this.dependencies.onUpdate({ phase: "searching", message: "Проверяем талоны у выбранных врачей…", candidate: null });
            const candidates: AppointmentCandidate[] = [];
            let failures = 0;
            // Последовательные запросы ограничивают нагрузку и не накладываются на следующий цикл.
            for (const doctor of options.doctors) {
                if (!active()) return;
                try {
                    const appointments = await this.dependencies.getAppointments(options.lpuId, doctor.id, controller.signal);
                    if (!active()) return;
                    for (const appointment of appointments) {
                        const time = new Date(appointment.visitStart).getTime();
                        if (time >= options.notBefore) {
                            candidates.push({ doctor, appointment });
                        }
                    }
                } catch {
                    if (!active()) return;
                    failures++;
                }
            }
            if (!active()) return;
            const candidate = candidates
                .filter(item => new Date(item.appointment.visitStart).getTime() >= Date.now())
                .sort((a, b) => new Date(a.appointment.visitStart).getTime() - new Date(b.appointment.visitStart).getTime())[0];
            if (candidate) {
                this.booking = true;
                this.dependencies.onUpdate({ phase: "booking", message: `Оформляем запись: ${candidate.doctor.name}. Дождитесь результата.`, candidate });
                try {
                    const result = await this.dependencies.bookAppointment(options.lpuId, options.profile, candidate.appointment);
                    if (active()) {
                        this.dependencies.onUpdate({ phase: result.status === "success" ? "success" : "error", message: result.message, candidate });
                    }
                } catch {
                    if (active()) this.dependencies.onUpdate({ phase: "error", message: "Результат записи неизвестен. Проверьте предстоящие посещения на сайте перед повторной попыткой.", candidate });
                } finally {
                    this.booking = false;
                    if (this.controller === controller) this.controller = null;
                }
                return;
            }
            const message = failures
                ? `Не удалось проверить врачей: ${failures} из ${options.doctors.length}. У остальных подходящих талонов нет.`
                : "У выбранных врачей пока нет подходящих талонов.";
            this.dependencies.onUpdate({ phase: "searching", message: `${message} Следующая проверка через ${intervalMs / 1000} сек.`, candidate: null });
            this.timer = setTimeout(() => { void search(); }, intervalMs);
        };
        void search();
    }
}
