import { Ionicons } from "@expo/vector-icons";
import { View, TextInput, TouchableOpacity } from "react-native";
import { forwardRef, useState } from "react";
import { appStyles, colors } from "@/styles/app";

function RenderInput(
    {
        icon,
        placeholder,
        value,
        setValue,
        isPassword,
        keyboardType,
        onSubmitEditing,
        onPress,
        editable = true,
    },
    ref
) {
    const [focused, setFocused] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    return (
        <View
            style={[
                appStyles.inputContainer,
                focused && appStyles.inputContainerFocused,
                editable === false && { backgroundColor: "#F2F5F2" },
            ]}
        >
            {icon ? (
                <Ionicons
                    name={icon}
                    size={20}
                    color={focused ? colors.primary : colors.inkMuted}
                    style={appStyles.inputIcon}
                />
            ) : null}
            <TextInput
                placeholder={placeholder}
                style={appStyles.input}
                value={value}
                onChangeText={setValue}
                placeholderTextColor={colors.inkMuted}
                secureTextEntry={Boolean(isPassword && !showPassword)}
                keyboardType={keyboardType}
                onSubmitEditing={onSubmitEditing}
                onPress={onPress}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                ref={ref}
                editable={editable}
            />
            {isPassword ? (
                <TouchableOpacity
                    onPress={() => setShowPassword((prev) => !prev)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                    <Ionicons
                        name={showPassword ? "eye-off-outline" : "eye-outline"}
                        size={20}
                        color={colors.inkMuted}
                    />
                </TouchableOpacity>
            ) : null}
        </View>
    );
}

export default forwardRef(RenderInput);
