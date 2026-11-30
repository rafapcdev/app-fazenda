import { Platform } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";

export default function DatePickerToggle({ show, value, onChange, onClose }) {
    if (!show) return null;

    const safeDate =
        value instanceof Date && !Number.isNaN(value.getTime()) ? value : new Date();

    return (
        <DateTimePicker
            value={safeDate}
            mode="date"
            display={Platform.OS === "ios" ? "spinner" : "calendar"}
            locale="pt-BR"
            onChange={(event, selectedDate) => {
                if (event.type === "set" && selectedDate) {
                    onChange(selectedDate);
                }
                if (Platform.OS !== "ios" || event.type === "dismissed" || event.type === "set") {
                    onClose();
                }
            }}
        />
    );
}
