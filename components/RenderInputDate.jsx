import { Ionicons } from "@expo/vector-icons";
import { TextInput, TouchableOpacity } from "react-native";
import { forwardRef } from "react";
import { appStyles, colors } from "../styles/app";

function RenderInputDate(
    { icon, placeholder, value, setValue, keyboardType, onSubmitEditing, onPress, editable = false },
    ref
) {
    return (
        <TouchableOpacity
            style={appStyles.inputContainer}
            onPress={onPress}
            activeOpacity={0.75}
        >
            <Ionicons
                name={icon}
                size={20}
                color={colors.primaryLight}
                style={appStyles.inputIcon}
            />
            <TextInput
                placeholder={placeholder}
                style={appStyles.input}
                value={value}
                onChangeText={setValue}
                placeholderTextColor={colors.inkMuted}
                keyboardType={keyboardType}
                onSubmitEditing={onSubmitEditing}
                ref={ref}
                editable={editable}
                pointerEvents="none"
            />
            <Ionicons name="chevron-down" size={18} color={colors.inkMuted} />
        </TouchableOpacity>
    );
}

export default forwardRef(RenderInputDate);
