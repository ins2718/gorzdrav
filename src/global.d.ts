type Profile = {
    id: string;
    lpu: string;
    lastName: string;
    firstName: string;
    middleName: string;
    birthDate: string;
    email: string;
    phone: string;
};

interface AppointmentSlot {
    id: string;
    visitStart: string;
    visitEnd: string;
    address: string;
    number: number | null;
    room: string;
}

interface Doctor {
    id: string;
    name: string;
}

interface ScheduleRoute {
    lpu?: string;
    speciality?: string;
}

interface AppointmentCandidate {
    doctor: Doctor;
    appointment: AppointmentSlot;
}

interface AppointmentSelection {
    date: string;
    time: string;
    profileId: string;
    doctorIds: string[];
}

interface AppointmentTarget {
    doctorId?: string;
    doctorName?: string;
    specialityId?: string;
    specialityName?: string;
}

interface SearchState {
    phase: "idle" | "searching" | "booking" | "success" | "error";
    message: string;
    candidate: AppointmentCandidate | null;
}

interface BookingResult {
    status: "success" | "rejected" | "unknown";
    message: string;
}
